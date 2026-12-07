import { methods, parsePaise, validDate } from './rent.mjs'

export function depositInput(fields, today, earliest) {
  const date = fields.date ?? today
  const refund = parsePaise(fields.refund || '0')
  const deduction = parsePaise(fields.deduction || '0')
  const reason = (fields.reason ?? '').trim()
  const method = fields.method ?? ''
  if (!validDate(date) || date > today || (earliest && date < earliest)) throw new Error('Enter a valid settlement date.')
  if (refund && !Object.hasOwn(methods, method)) throw new Error('Choose a refund payment method.')
  if (deduction && !reason) throw new Error('Enter a reason for the deposit deduction.')
  if (reason.length > 300) throw new Error('Keep the deduction reason to 300 characters.')
  return { date, refund, deduction, reason, method: refund ? method : '' }
}

export function depositSummary(original, entries) {
  const refunded = entries.reduce((total, entry) => total + entry.refund, 0)
  const deducted = entries.reduce((total, entry) => total + entry.deduction, 0)
  const balance = original - refunded - deducted
  const status = balance === 0 ? (refunded || !deducted ? 'Fully returned' : 'Fully deducted') :
    (refunded ? 'Partly returned' : 'Held')
  return { refunded, deducted, balance, status }
}

export function createDepositStore(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS deposit_entries (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('tenant', 'stay')),
    record_id INTEGER NOT NULL, date TEXT NOT NULL, refund INTEGER NOT NULL,
    deduction INTEGER NOT NULL, reason TEXT NOT NULL, method TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS deposit_entries_record ON deposit_entries(kind, record_id, date, id);`)
  const list = db.prepare(`SELECT date, refund, deduction, reason, method FROM deposit_entries
    WHERE kind = ? AND record_id = ? ORDER BY date, id`)
  const insert = db.prepare(`INSERT INTO deposit_entries(kind, record_id, date, refund, deduction, reason, method)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
  return {
    list: (kind, id, initial = []) => [...initial, ...list.all(kind, id)],
    record(kind, id, original, entry, initial = []) {
      const previous = [...initial, ...list.all(kind, id)]
      if (entry.refund + entry.deduction > depositSummary(original, previous).balance) {
        throw new Error('Refund and deduction exceed the deposit still held.')
      }
      if (entry.refund || entry.deduction) insert.run(kind, id, entry.date, entry.refund, entry.deduction, entry.reason, entry.method)
    },
  }
}
