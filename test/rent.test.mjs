import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dueDate, parsePaise, rentForMonth } from '../rent.mjs'

test('rent dates handle short months and mid-month move-in', () => {
  assert.equal(dueDate('2028-02', 31, '2028-01-01'), '2028-02-29')
  assert.equal(dueDate('2026-02', 31, '2026-01-01'), '2026-02-28')
  assert.equal(dueDate('2026-11', 5, '2026-11-15'), '2026-11-15')
})

test('money conversion is exact and rejects excess precision', () => {
  assert.equal(parsePaise('10.07'), 1007)
  assert.throws(() => parsePaise('1.999'))
  assert.throws(() => parsePaise('-1'))
})

test('rent revisions preserve the earlier monthly amounts', () => {
  const terms = [{ month: '2026-11', rent: 800000 }, { month: '2027-01', rent: 900000 }]
  assert.equal(rentForMonth(terms, '2026-10'), 0)
  assert.equal(rentForMonth(terms, '2026-12'), 800000)
  assert.equal(rentForMonth(terms, '2027-01'), 900000)
})
