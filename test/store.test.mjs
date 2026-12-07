import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore } from '../store.mjs'

test('saved properties and spaces survive reopening the database', () => {
  const directory = mkdtempSync(join(tmpdir(), 'property-manager-'))
  const filename = join(directory, 'data.sqlite')
  let store = createStore(filename)
  try {
    store.addProperty({ name: 'Warehouse', type: 'godown' })
    store.addSpace(1, { name: 'Unit 1', beds: [] })
    store.close()
    store = createStore(filename)
    assert.equal(store.list()[0].spaces[0].name, 'Unit 1')
  } finally {
    store.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
