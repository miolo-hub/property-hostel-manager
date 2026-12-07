import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newProperty, newSpace } from '../properties.mjs'

test('a building can contain named units with or without a floor', () => {
  const building = newProperty({ name: ' Lakshmi Building ', type: 'building' })
  assert.equal(building.name, 'Lakshmi Building')
  assert.deepEqual(newSpace(building, { name: 'House 2', floor: 'Ground floor' }), {
    name: 'House 2', floor: 'Ground floor', beds: [], status: 'vacant',
  })
  assert.equal(newSpace(building, { name: 'House 3' }).floor, '')
})

test('a PG can track a whole room or distinct beds', () => {
  const roomHostel = newProperty({ name: 'Sai PG', type: 'hostel', tracking: 'room' })
  const bedHostel = newProperty({ name: 'Sai PG', type: 'hostel', tracking: 'bed' })
  assert.deepEqual(newSpace(roomHostel, { name: '101' }).beds, [])
  assert.deepEqual(newSpace(bedHostel, { name: '102', bedCount: '2' }).beds, ['Bed 1', 'Bed 2'])
  for (const bedCount of ['0', '2.5', '', '101']) {
    assert.throws(() => newSpace(bedHostel, { name: '103', bedCount }), /bed count/i)
  }
})

test('invalid property and space inputs are rejected', () => {
  assert.throws(() => newProperty({ name: '', type: 'godown' }), /property name/i)
  assert.throws(() => newProperty({ name: 'Warehouse', type: 'invalid' }), /property type/i)
  const godown = newProperty({ name: 'Warehouse', type: 'godown' })
  assert.throws(() => newSpace(godown, { name: '' }), /space name/i)
})
