import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stayCharge, overlaps } from '../stays.mjs'

test('daily rates charge at least one night and round up elapsed days', () => {
  assert.equal(stayCharge('2026-12-07T14:00', '2026-12-08T11:00', 'daily', 70000), 70000)
  assert.equal(stayCharge('2026-12-07T14:00', '2026-12-09T15:00', 'daily', 70000), 210000)
})

test('monthly rates clamp the end of short months', () => {
  assert.equal(stayCharge('2027-01-31T10:00', '2027-02-28T10:00', 'monthly', 500000), 500000)
  assert.equal(stayCharge('2027-01-31T10:00', '2027-02-28T10:01', 'monthly', 500000), 1000000)
})

test('a stay can begin at the exact time another stay ends', () => {
  assert.equal(overlaps('2026-12-07T15:00', '2026-12-08T12:00', '2026-12-08T12:00', '2026-12-09T12:00'), false)
  assert.equal(overlaps('2026-12-07T15:00', '2026-12-08T12:00', '2026-12-08T11:59', '2026-12-09T12:00'), true)
})
