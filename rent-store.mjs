import { rentForMonth } from './rent.mjs'
import { depositSummary } from './deposits.mjs'
import { transaction } from './db-transaction.mjs'

export function createRentStore(db, deposits) {
  db.exec(`CREATE TABLE IF NOT EXISTS monthly_tenants (
    id INTEGER PRIMARY KEY, location TEXT NOT NULL, data TEXT NOT NULL, moved_out TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS monthly_active_location ON monthly_tenants(location) WHERE moved_out IS NULL;
  CREATE TABLE IF NOT EXISTS rent_terms (
    tenant_id INTEGER NOT NULL REFERENCES monthly_tenants(id), month TEXT NOT NULL, rent INTEGER NOT NULL,
    PRIMARY KEY (tenant_id, month)
  );
  CREATE TABLE IF NOT EXISTS rent_payments (
    id INTEGER PRIMARY KEY, tenant_id INTEGER NOT NULL REFERENCES monthly_tenants(id),
    date TEXT NOT NULL, method TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS rent_allocations (
    payment_id INTEGER NOT NULL REFERENCES rent_payments(id), month TEXT NOT NULL, amount INTEGER NOT NULL,
    PRIMARY KEY (payment_id, month)
  );
  CREATE TABLE IF NOT EXISTS rent_payment_voids (
    payment_id INTEGER PRIMARY KEY REFERENCES rent_payments(id), date TEXT NOT NULL, reason TEXT NOT NULL
  );`)
  const tenants = db.prepare('SELECT * FROM monthly_tenants ORDER BY id DESC')
  const tenant = db.prepare('SELECT * FROM monthly_tenants WHERE id = ?')
  const saveDetails = db.prepare('UPDATE monthly_tenants SET data = json_patch(data, ?) WHERE id = ?')
  const closeTenant = db.prepare('UPDATE monthly_tenants SET moved_out = ? WHERE id = ?')
  const terms = db.prepare('SELECT month, rent FROM rent_terms WHERE tenant_id = ? ORDER BY month')
  const priorTenancy = db.prepare('SELECT 1 FROM monthly_tenants WHERE location = ? AND moved_out > ? LIMIT 1')
  const addTenant = db.prepare('INSERT INTO monthly_tenants (location, data) VALUES (?, ?) ON CONFLICT(location) WHERE moved_out IS NULL DO NOTHING')
  const addTerm = db.prepare('INSERT INTO rent_terms (tenant_id, month, rent) VALUES (?, ?, ?)')
  const insertPayment = db.prepare('INSERT INTO rent_payments (tenant_id, date, method) VALUES (?, ?, ?)')
  const insertAllocation = db.prepare('INSERT INTO rent_allocations (payment_id, month, amount) VALUES (?, ?, ?)')
  const voidPayment = db.prepare('INSERT INTO rent_payment_voids (payment_id, date, reason) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
  const findPayment = db.prepare('SELECT id FROM rent_payments WHERE id = ?')
  const payments = db.prepare(`SELECT p.id, p.date, p.method, a.month, a.amount, v.reason AS voidReason FROM rent_payments p LEFT JOIN rent_payment_voids v ON v.payment_id = p.id
    JOIN rent_allocations a ON a.payment_id = p.id WHERE p.tenant_id = ? ORDER BY p.date DESC, p.id DESC, a.month`)
  const sumForMonth = db.prepare(`SELECT COALESCE(SUM(a.amount), 0) AS total
    FROM rent_allocations a JOIN rent_payments p ON p.id = a.payment_id WHERE p.tenant_id = ? AND a.month = ? AND NOT EXISTS (SELECT 1 FROM rent_payment_voids v WHERE v.payment_id = p.id)`)
  const anyPaidFrom = db.prepare(`SELECT 1 FROM rent_allocations a JOIN rent_payments p ON p.id = a.payment_id
    WHERE p.tenant_id = ? AND a.month >= ? AND NOT EXISTS (SELECT 1 FROM rent_payment_voids v WHERE v.payment_id = p.id) LIMIT 1`)
  const decode = row => ({ ...JSON.parse(row.data), id: row.id, location: row.location, movedOut: row.moved_out })
  function recordPayment(id, payment) {
    const movedOut = tenant.get(id).moved_out
    const schedule = terms.all(id)
    for (const { month, amount } of payment.allocations) {
      if (movedOut && month > movedOut.slice(0, 7)) throw new Error('No rent is scheduled after the move-out month.')
      const remaining = rentForMonth(schedule, month) - sumForMonth.get(id, month).total
      if (amount > remaining) throw new Error('An amount exceeds the rent still due for its month.')
    }
    const { lastInsertRowid } = insertPayment.run(id, payment.date, payment.method)
    for (const { month, amount } of payment.allocations) insertAllocation.run(lastInsertRowid, month, amount)
  }
  return {
    list: () => tenants.all().map(decode),
    profile(id) {
      const row = tenant.get(id)
      return row && { ...decode(row), terms: terms.all(id), payments: payments.all(id), deposits: deposits.list('tenant', id) }
    },
    add(location, { rent, advance, ...record }) {
      return transaction(db, () => {
        const booking = db.prepare("SELECT 1 FROM hostel_stays WHERE location = ? AND state != 'closed' AND check_out > ? LIMIT 1")
        if (booking.get(location, record.moveIn + 'T00:00') || priorTenancy.get(location, record.moveIn)) return null
        const change = addTenant.run(location, JSON.stringify(record))
        if (!change.changes) return null
        const id = change.lastInsertRowid
        addTerm.run(id, record.moveIn.slice(0, 7), rent)
        if (advance) recordPayment(id, advance)
        return id
      })
    },
    voidPayment(id, date, reason) {
      return transaction(db, () => {
        if (!findPayment.get(id) || !voidPayment.run(id, date, reason).changes) throw new Error('This payment is missing or already corrected.')
      })
    },
    updateTenancy(id, details) {
      return transaction(db, () => {
        const current = decode(tenant.get(id))
        if (current.movedOut && details.joiningDate > current.movedOut) throw new Error('Joining date cannot be after move-out.')
        const { refunded, deducted } = depositSummary(current.deposit, deposits.list('tenant', id))
        if (details.deposit < refunded + deducted) throw new Error('Deposit cannot be less than refunds and deductions already recorded.')
        saveDetails.run(JSON.stringify(details), id)
      })
    },
    updateContact: (id, contact) => saveDetails.run(JSON.stringify(contact), id),
    pay: (id, payment) => transaction(db, () => recordPayment(id, payment)),
    close(id, entry) {
      return transaction(db, () => {
        const record = decode(tenant.get(id))
        if (record.movedOut) throw new Error('This tenant has already moved out.')
        if (entry.date < record.moveIn) throw new Error('Move-out cannot be before move-in.')
        deposits.record('tenant', id, record.deposit, entry)
        closeTenant.run(entry.date, id)
      })
    },
    settleDeposit(id, entry) {
      return transaction(db, () => {
        const record = decode(tenant.get(id))
        if (!record.movedOut || entry.date < record.movedOut) throw new Error('Record move-out before settling the deposit.')
        deposits.record('tenant', id, record.deposit, entry)
      })
    },
    revise(id, month, rent, currentMonth) {
      return transaction(db, () => {
        if (tenant.get(id).moved_out) throw new Error('This tenant has moved out.')
        const schedule = terms.all(id)
        if (month <= currentMonth || month <= schedule.at(-1).month || anyPaidFrom.get(id, month)) {
          throw new Error('Choose a later month with no payments already recorded for it or subsequent months.')
        }
        addTerm.run(id, month, rent)
      })
    },
  }
}
