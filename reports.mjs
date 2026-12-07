import { availableLocations, dueDate, rentForMonth } from './rent.mjs'
import { depositSummary } from './deposits.mjs'

const total = (rows, key = 'amount') => rows.reduce((sum, row) => sum + row[key], 0)
const nextMonth = month => {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7)
}

export function monthlyDue(tenant, month) {
  if (tenant.movedOut && month > tenant.movedOut.slice(0, 7)) return null
  const amount = rentForMonth(tenant.terms, month)
  if (!amount) return null
  const paid = total(tenant.payments.filter(payment => !payment.voidReason && payment.month === month))
  return { month, amount, paid, balance: Math.max(0, amount - paid), date: dueDate(month, tenant.dueDay, tenant.moveIn) }
}

export function reportInputs(store, properties) {
  const locationIndex = new Map(properties.flatMap(property => availableLocations([property]).map(location =>
    [location.key, { ...location, propertyId: property.id }])))
  const attach = (row, href) => ({ ...row, href, label: locationIndex.get(row.location)?.label ?? 'Space unavailable',
    propertyId: locationIndex.get(row.location)?.propertyId })
  return {
    tenants: store.rent.list().map(row => attach(store.rent.profile(row.id), '/people/' + row.id)),
    stays: store.stays.list().map(row => attach(store.stays.profile(row.id), '/people/stays/' + row.id)),
    locations: [...locationIndex.values()],
  }
}

export function monthlyReport(model, records, month, propertyId, date, states) {
  const inScope = row => !propertyId || row.propertyId === propertyId
  const inMonth = row => inScope(row) && row.date.startsWith(month)
  const receipts = model.received.filter(row => inMonth(row) && !row.voidReason)
  const expenses = model.spent.filter(row => inMonth(row) && !row.replacedBy)
  const dues = records.tenants.filter(inScope).map(tenant => ({ ...monthlyDue(tenant, month), name: tenant.name, label: tenant.label, href: tenant.href }))
    .filter(due => due.amount)
  const deposits = [...records.tenants, ...records.stays].filter(inScope).reduce((sum, record) => {
    const collected = record.moveIn ?? record.recordedOn ?? record.checkIn.slice(0, 10)
    if (collected > date) return sum
    return sum + depositSummary(record.deposit, record.deposits.filter(entry => entry.date <= date)).balance
  }, 0)
  const locations = records.locations.filter(inScope)
  const categories = new Map()
  for (const expense of expenses) categories.set(expense.category, (categories.get(expense.category) ?? 0) + expense.amount)
  return {
    rentDue: total(dues), rentPaid: total(receipts.filter(row => row.kind === 'Rent')),
    rentApplied: total(dues, 'paid'), rentStillDue: total(dues, 'balance'),
    staysPaid: total(receipts.filter(row => row.kind === 'Hostel stay')),
    expensesPaid: total(expenses), vacantExpenses: total(expenses.filter(row => row.vacant)),
    deposits, refunds: total(model.refunds.filter(inMonth)), categories, dues,
    occupied: locations.filter(room => ['Occupied', 'Checkout due'].includes(states.get(room.key))).length,
    reserved: locations.filter(room => states.get(room.key) === 'Reserved').length,
    vacant: locations.filter(room => !states.has(room.key)).length,
  }
}

export function monthSnapshot(month, today) {
  const [year, number] = month.split('-').map(Number)
  const end = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10)
  return month === today.slice(0, 7) ? today : end
}

export function homeAttention(records, today) {
  const currentMonth = today.slice(0, 7)
  const dues = []
  const attention = []
  for (const tenant of records.tenants) {
    const end = tenant.movedOut && tenant.movedOut < today ? tenant.movedOut.slice(0, 7) : currentMonth
    for (let month = tenant.moveIn.slice(0, 7); month <= end; month = nextMonth(month)) {
      const due = monthlyDue(tenant, month)
      if (!due?.balance || due.date > today) continue
      dues.push({ ...due, name: tenant.name, label: tenant.label, href: tenant.href + '?month=' + month,
        title: due.date === today ? 'Rent due today' : 'Rent overdue', action: 'Record payment' })
    }
  }
  const tomorrow = new Date(Date.parse(today + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10)
  for (const stay of records.stays) {
    if (stay.state === 'closed') continue
    const arrival = stay.checkIn.slice(0, 10)
    const departure = stay.checkOut.slice(0, 10)
    if (stay.state === 'occupied' && departure <= tomorrow) {
      attention.push({ ...stay, date: departure, title: 'Guest checkout', action: 'Open stay' })
    } else if (stay.state === 'reserved' && arrival >= today && arrival <= tomorrow) {
      attention.push({ ...stay, date: arrival, title: 'Reservation starting soon', action: 'Open stay' })
    }
  }
  for (const record of [...records.tenants, ...records.stays]) {
    const date = record.movedOut ?? record.departed
    if (!date) continue
    const { balance } = depositSummary(record.deposit, record.deposits)
    if (balance) attention.push({ ...record, date, balance, title: 'Deposit refund pending', action: 'Open deposit' })
  }
  return [...dues, ...attention].sort((a, b) => a.date.localeCompare(b.date))
}

export function csvRows(rows) {
  const escape = value => {
    let text = String(value)
    if (typeof value === 'string' && /^\s*[=+\-@\t\r\n]/.test(text)) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }
  return '\uFEFF' + rows.map(row => row.map(escape).join(',')).join('\r\n') + '\r\n'
}

export function createSettingsStore(db) {
  db.exec('CREATE TABLE IF NOT EXISTS app_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const find = db.prepare("SELECT value FROM app_settings WHERE name = 'reminders'")
  const save = db.prepare("INSERT INTO app_settings (name, value) VALUES ('reminders', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value")
  return { reminders: () => find.get()?.value !== 'off', setReminders: enabled => save.run(enabled ? 'on' : 'off') }
}
