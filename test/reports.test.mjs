import { test } from 'node:test'
import assert from 'node:assert/strict'
import { csvRows } from '../reports.mjs'

test('report exports quote commas and protect user-provided values from spreadsheet formulas', () => {
  const expected = `\uFEFF"Property","'=1+1"\r\n"Notes","A, ""B"""\r\n`
  assert.equal(csvRows([['Property', '=1+1'], ['Notes', 'A, "B"']]), expected)
})
