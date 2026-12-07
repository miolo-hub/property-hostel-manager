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
    store.addProperty({ name: 'Hostel', type: 'hostel', tracking: 'flat' })
    store.addSpace(2, { name: '101', beds: [] })
    assert.equal(store.addArea(2, { name: 'Hall', beds: ['Bed 1'] }), true)
    store.close()
    store = createStore(filename)
    const [godown, hostel] = store.list()
    assert.equal(godown.spaces[0].name, 'Unit 1')
    assert.deepEqual(godown.spaces[0].areas, [])
    assert.deepEqual(hostel.spaces[0].areas[0], { id: 1, name: 'Hall', beds: ['Bed 1'] })
  } finally {
    store.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
