import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createApp } from '../server.mjs'

test('public signup creates private workspaces and existing owner data stays separate', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'property-accounts-'))
  const auth = { username: 'owner', password: 'existing-owner-password' }
  const config = { filename: join(directory, 'legacy.sqlite'), accountsDir: join(directory, 'accounts'), auth }
  const server = createApp(config)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    rmSync(directory, { recursive: true, force: true })
  })
  const root = 'http://127.0.0.1:' + server.address().port
  const basic = { authorization: 'Basic ' + Buffer.from(auth.username + ':' + auth.password).toString('base64') }
  const read = (path, headers = {}) => fetch(root + path, { headers, redirect: 'manual' })
  const post = (path, fields, headers = {}) => fetch(root + path, {
    method: 'POST', redirect: 'manual', headers: { origin: root, ...headers }, body: new URLSearchParams(fields),
  })
  const ownerHome = await read('/')
  assert.equal(ownerHome.status, 200)
  assert.match(await ownerHome.text(), /Create an account/)
  assert.equal((await read('/reports.csv')).status, 401)
  assert.equal((await post('/properties', { name: 'Existing Owner Hostel', type: 'hostel' }, basic)).status, 303)

  async function signup(username) {
    const result = await post('/sign-up', { username, password: 'test-strong-password' })
    assert.equal(result.status, 303)
    const cookie = result.headers.get('set-cookie')
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /SameSite=Lax/)
    return { cookie: cookie.split(';')[0] }
  }

  const first = await signup('first-owner')
  const second = await signup('second-owner')
  assert.equal((await post('/sign-up', { username: 'OWNER', password: 'test-strong-password' })).status, 409)
  assert.equal((await post('/sign-up', { username: 'other-owner', password: 'test-strong-password' }, { origin: 'https://example.org' })).status, 403)
  assert.equal((await post('/properties', { name: 'First Private Hostel', type: 'hostel' }, first)).status, 303)
  assert.equal((await post('/properties/1/spaces', { name: 'Room 101' }, second)).status, 404)
  assert.match(await (await read('/properties', first)).text(), /First Private Hostel/)
  assert.doesNotMatch(await (await read('/properties', second)).text(), /First Private Hostel|Existing Owner Hostel/)
  assert.doesNotMatch(await (await read('/properties', first)).text(), /Existing Owner Hostel/)
  assert.match(await (await read('/properties', basic)).text(), /Existing Owner Hostel/)
  assert.doesNotMatch(await (await read('/reports.csv?property=1', second)).text(), /First Private Hostel/)
  assert.equal((await read('/reports.csv?property=1', second)).status, 404)
  assert.match(await (await read('/reports.csv?property=1', first)).text(), /First Private Hostel/)

  assert.equal((await post('/sign-out', {}, first)).status, 303)
  assert.equal((await read('/properties', first)).status, 303)
  assert.equal((await post('/sign-in', { username: 'first-owner', password: 'wrong-password' })).status, 401)
  const signIn = await post('/sign-in', { username: 'FIRST-OWNER', password: 'test-strong-password' })
  assert.equal(signIn.status, 303)
  assert.match(await (await read('/properties', { cookie: signIn.headers.get('set-cookie').split(';')[0] })).text(), /First Private Hostel/)
})
