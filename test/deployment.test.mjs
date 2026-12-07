import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createApp, deploymentConfig } from '../server.mjs'

test('hosted mode requires a volume and owner credentials', () => {
  const env = { RAILWAY_ENVIRONMENT_ID: 'production', PORT: '8080' }
  assert.throws(() => deploymentConfig(env), /volume/i)
  assert.throws(() => deploymentConfig({ ...env, RAILWAY_VOLUME_MOUNT_PATH: '/data' }), /password/i)
  const config = deploymentConfig({ ...env, RAILWAY_VOLUME_MOUNT_PATH: '/data', APP_OWNER_PASSWORD: 'aB8!f2Qz' })
  assert.throws(() => deploymentConfig({
    ...env, RAILWAY_VOLUME_MOUNT_PATH: '/data', APP_OWNER_PASSWORD: 'short77',
  }), /password/i)
  assert.equal(config.host, '0.0.0.0')
  assert.equal(config.port, 8080)
  assert.equal(config.secureCookies, true)
  assert.match(config.accountsDir, /data[\\/]accounts$/)
  assert.match(config.filename, /data[\\/]property-manager.sqlite$/)
})

test('health is public and owner records and writes require authentication', async t => {
  const auth = { username: 'owner', password: 'aB8!f2Qz' }
  const server = createApp({ auth })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const root = 'http://127.0.0.1:' + server.address().port
  const health = await fetch(root + '/healthz')
  assert.equal(health.status, 200)
  assert.equal(await health.text(), 'ok')
  for (const path of ['/', '/people', '/money', '/reports.csv']) {
    const response = await fetch(root + path)
    assert.equal(response.status, 401)
    assert.match(response.headers.get('www-authenticate'), /^Basic /)
  }
  assert.equal((await fetch(root + '/properties', { method: 'POST', body: new URLSearchParams({ name: 'Unauthorized' }) })).status, 401)
  const authorization = 'Basic ' + Buffer.from(auth.username + ':' + auth.password).toString('base64')
  const owner = await fetch(root, { headers: { authorization } })
  assert.equal(owner.status, 200)
  assert.match(owner.headers.get('cache-control'), /no-store/)
  assert.match(await owner.text(), /Portfolio overview/)
  const properties = await fetch(root + '/properties', { headers: { authorization } })
  assert.equal(properties.headers.get('referrer-policy'), 'same-origin')
  const save = (path, origin, fields) => fetch(root + path, {
    method: 'POST', redirect: 'manual', headers: { authorization, origin }, body: new URLSearchParams(fields),
  })
  const fields = { name: 'Hostel Flat Forms', type: 'hostel', tracking: 'flat' }
  assert.equal((await save('/properties', 'null', fields)).status, 403)
  assert.equal((await save('/properties', 'https://external.invalid', fields)).status, 403)
  assert.equal((await save('/properties', root, fields)).status, 303)
  assert.equal((await save('/properties/1/spaces', root, { name: '101' })).status, 303)
  assert.equal((await save('/properties/1/spaces/1/areas', root, { name: 'Hall', bedCount: '2' })).status, 303)
  const saved = await fetch(root + '/properties', { headers: { authorization } })
  assert.match(await saved.text(), /Hall[\s\S]*2 \/ 2 vacant/)
})
