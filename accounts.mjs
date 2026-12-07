import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { createStore } from './store.mjs'

const derive = promisify(scrypt)
const digest = value => createHash('sha256').update(value).digest('hex')
const sessionSeconds = 7 * 24 * 60 * 60
const loginWindowMs = 60_000
const signupWindowMs = 3_600_000
const ownerWorkspace = 'existing-owner'
const namePattern = /^[a-z0-9][a-z0-9_.-]{2,39}$/
const keyPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

export function accountUsername(value = '') {
  return value.trim().toLowerCase()
}

export class AccountError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export function createAccounts({ directory, auth, secure = false }) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(directory, 'accounts.sqlite'))
  const legacyName = accountUsername(auth.username)
  const legacyDigest = Buffer.from(digest(auth.password), 'hex')
  const cookieName = secure ? '__Host-property_session' : 'property_session'
  const attempts = new Map()
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (
    username TEXT PRIMARY KEY, workspace TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, workspace TEXT NOT NULL, username TEXT NOT NULL, expiry INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expiry);`)
  const userByName = db.prepare('SELECT * FROM accounts WHERE username = ?')
  const insertUser = db.prepare('INSERT INTO accounts (username, workspace, salt, password_hash) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
  const insertSession = db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)')
  const findSession = db.prepare('SELECT workspace, username FROM sessions WHERE token_hash = ? AND expiry > ?')
  const deleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?')
  const expireSessions = db.prepare('DELETE FROM sessions WHERE expiry <= ?')
  const unknownSalt = randomBytes(16).toString('hex')
  const unknownHash = randomBytes(64)

  function allowAttempt(key, limit, ttl) {
    const now = Date.now()
    const previous = attempts.get(key)
    if (previous && previous.expiry > now) {
      if (previous.count >= limit) throw new AccountError('Too many attempts. Please try again later.', 429)
      previous.count++
      return
    }
    if (attempts.size >= 4096) {
      for (const [entry, value] of attempts) if (value.expiry <= now) attempts.delete(entry)
      if (attempts.size >= 4096) throw new AccountError('Please try again in a minute.', 429)
    }
    attempts.set(key, { count: 1, expiry: now + ttl })
  }

  function newSession(username, workspace, previousToken) {
    const token = randomBytes(32).toString('base64url')
    const now = Math.floor(Date.now() / 1000)
    expireSessions.run(now)
    if (previousToken) deleteSession.run(digest(previousToken))
    insertSession.run(digest(token), workspace, username, now + sessionSeconds)
    return token
  }

  function tokenFromCookie(header = '') {
    const token = header.split(';').map(value => value.trim()).find(value => value.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
    return /^[A-Za-z0-9_-]{43}$/.test(token ?? '') ? token : undefined
  }

  return {
    close: () => db.close(),
    cookie(token = '') {
      return cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
        (token ? sessionSeconds : 0) + (secure ? '; Secure' : '')
    },
    session(header) {
      const token = tokenFromCookie(header)
      if (!token) return undefined
      return findSession.get(digest(token), Math.floor(Date.now() / 1000))
    },
    async signup(fields, address, cookieHeader) {
      allowAttempt('signup:' + address, 8, signupWindowMs)
      allowAttempt('signup:global', 50, loginWindowMs)
      const username = accountUsername(fields.username)
      const password = fields.password ?? ''
      if (!namePattern.test(username)) throw new AccountError('Use 3–40 letters, numbers, dots, hyphens or underscores for the username.', 400)
      if (password.length < 12 || password.length > 128) throw new AccountError('Use a password with 12–128 characters.', 400)
      if (username === legacyName || userByName.get(username)) throw new AccountError('That username is already taken.', 409)
      const workspace = randomUUID()
      const salt = randomBytes(16).toString('hex')
      const hash = await derive(password, salt, 64)
      if (!insertUser.run(username, workspace, salt, hash.toString('hex')).changes) {
        throw new AccountError('That username is already taken.', 409)
      }
      return newSession(username, workspace, tokenFromCookie(cookieHeader))
    },
    async login(fields, address, cookieHeader) {
      const username = accountUsername(fields.username)
      const password = fields.password ?? ''
      allowAttempt('login:' + address, 30, loginWindowMs)
      allowAttempt('login:global', 120, loginWindowMs)
      if (!password || password.length > 128 || !username || username.length > 80) {
        throw new AccountError('Invalid username or password.', 401)
      }
      const user = userByName.get(username)
      const computed = await derive(password, user?.salt ?? unknownSalt, 64)
      const match = timingSafeEqual(computed, user ? Buffer.from(user.password_hash, 'hex') : unknownHash)
      if (user && match) return newSession(username, user.workspace, tokenFromCookie(cookieHeader))
      const ownerMatch = timingSafeEqual(Buffer.from(digest(password), 'hex'), legacyDigest)
      if (username === legacyName && ownerMatch) return newSession(legacyName, ownerWorkspace, tokenFromCookie(cookieHeader))
      throw new AccountError('Invalid username or password.', 401)
    },
    signout(header) {
      const token = tokenFromCookie(header)
      if (token) deleteSession.run(digest(token))
    },
    storeFor(session, fallback) {
      if (session.workspace === ownerWorkspace) return fallback
      if (!keyPattern.test(session.workspace)) throw new Error('Invalid workspace identifier.')
      return createStore(join(directory, 'workspace-' + session.workspace + '.sqlite'))
    },
  }
}
