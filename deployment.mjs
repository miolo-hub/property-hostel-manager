import { isAbsolute, join } from 'node:path'
import { createHash, timingSafeEqual } from 'node:crypto'

export function deploymentConfig(env) {
  const hosted = Boolean(env.RAILWAY_ENVIRONMENT_ID)
  const mount = env.RAILWAY_VOLUME_MOUNT_PATH
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.')
  if (hosted && (!mount || !isAbsolute(mount))) throw new Error('A Railway volume mount is required for SQLite.')
  const password = env.APP_OWNER_PASSWORD
  if ((hosted || password) && (!password || password.length < 8)) throw new Error('Set an owner password of at least 8 characters.')
  const username = env.APP_OWNER_USERNAME || 'owner'
  if (!/^[A-Za-z0-9_.@-]{1,80}$/.test(username)) throw new Error('Set a valid owner username.')
  return {
    port,
    host: hosted ? '0.0.0.0' : '127.0.0.1',
    filename: hosted ? join(mount, 'property-manager.sqlite') : (env.PROPERTY_DB ?? 'property-manager.sqlite'),
    accountsDir: hosted ? join(mount, 'accounts') : env.PROPERTY_ACCOUNTS_DIR,
    secureCookies: hosted,
    auth: password ? { username, password } : undefined,
  }
}

const digest = value => createHash('sha256').update(value).digest()

export function authorizedOwner(auth) {
  if (!auth) return () => true
  const expected = digest(auth.username + ':' + auth.password)
  return header => {
    const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header ?? '')
    return Boolean(match && timingSafeEqual(expected, digest(Buffer.from(match[1], 'base64'))))
  }
}
