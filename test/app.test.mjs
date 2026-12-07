import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../server.mjs'

let server, base
before(async () => {
  server = createApp()
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  base = 'http://127.0.0.1:' + server.address().port
})
after(() => new Promise(resolve => server.close(resolve)))

test('Home has the five owner sections and meaningful empty-state actions', async () => {
  const response = await fetch(base)
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /name="viewport"/)
  assert.match(html, /aria-current="page">Home/)
  for (const section of ['Properties', 'People', 'Money', 'Reports']) {
    assert.match(html, new RegExp('>' + section + '</a>'))
  }
  assert.match(html, /Add your first property/)
  assert.match(html, /Collected this month/)
  assert.match(html, /Still to collect/)
  assert.match(html, /Expenses this month/)
  assert.match(html, /Occupied \/ vacant units/)
})

test('navigation destinations work on direct visits', async () => {
  for (const path of ['properties', 'people', 'money', 'reports']) {
    const response = await fetch(base + '/' + path)
    assert.equal(response.status, 200)
    assert.match(await response.text(), new RegExp('href="/' + path + '" aria-current="page"'))
  }
})

test('stylesheet is served and unknown routes return 404', async () => {
  const css = await fetch(base + '/app.css')
  assert.match(css.headers.get('content-type'), /text\/css/)
  assert.match(await css.text(), /@media/)
  assert.equal((await fetch(base + '/unknown')).status, 404)
  assert.equal((await fetch(base, { method: 'POST' })).status, 405)
})

test('property and space forms save records and escape user text', async () => {
  const post = (path, fields) => fetch(base + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  })
  const property = await post('/properties', { name: '<Sai PG>', type: 'hostel', tracking: 'bed' })
  assert.equal(property.status, 303)
  const space = await post('/properties/1/spaces', { name: '101', bedCount: '2' })
  assert.equal(space.status, 303)
  const html = await (await fetch(base + '/properties')).text()
  assert.match(html, /&lt;Sai PG&gt;/)
  assert.match(html, /Bed 2 · Vacant/)
  assert.equal((await post('/properties/1/spaces', { name: '102', bedCount: '0' })).status, 400)
  assert.equal((await post('/properties/999/spaces', { name: '102', bedCount: '1' })).status, 404)
})

test('cross-origin forms cannot modify local property records', async () => {
  const response = await fetch(base + '/properties', {
    method: 'POST', redirect: 'manual', headers: { Origin: 'https://example.org' },
    body: new URLSearchParams({ name: 'Unwanted property', type: 'godown' }),
  })
  assert.equal(response.status, 403)
  assert.doesNotMatch(await (await fetch(base + '/properties')).text(), /Unwanted property/)
})
