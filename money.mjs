import { transaction } from './db-transaction.mjs'
import { availableLocations, methods, parsePaise, validDate } from './rent.mjs'

export const categories = {
  electricity: 'Electricity', water: 'Water', groceries: 'Groceries', repairs: 'Repairs', labour: 'Labour',
  cleaning: 'Cleaning', internet: 'Internet', maintenance: 'Maintenance', other: 'Other',
}

export function expenseTargets(properties) {
  return properties.flatMap(property => {
    const locations = availableLocations([property])
    const targets = locations.map(location => ({ ...location, propertyId: property.id }))
    const floors = new Map()
    for (const space of property.spaces) {
      const keys = locations.filter(location => location.key.split('/')[0] === String(space.id)).map(location => location.key)
      if (space.floor) floors.set(space.floor, [...(floors.get(space.floor) ?? []), ...keys])
      if (space.beds.length || property.tracking === 'flat') {
        targets.push({ key: 'space:' + space.id, label: property.name + ' · ' + space.name + ' (whole space)', propertyId: property.id, keys })
      }
      for (const area of space.areas) {
        targets.push({ key: 'area:' + area.id, label: property.name + ' · ' + space.name + ' · ' + area.name + ' (whole area)',
          propertyId: property.id, keys: keys.filter(key => key.includes('/area/' + area.id + '/')) })
      }
    }
    for (const [floor, keys] of floors) targets.push({ key: 'floor:' + floor, label: property.name + ' · ' + floor + ' (whole floor)', propertyId: property.id, keys })
    return targets
  })
}

export function expenseInput(fields, properties, targets, today) {
  const propertyId = Number(fields.property)
  const property = properties.find(item => item.id === propertyId)
  if (!property) throw new Error('Choose an existing property.')
  const target = fields.target ?? ''
  if (target && !targets.some(item => item.propertyId === propertyId && item.key === target)) throw new Error('Choose a space in the selected property.')
  const amount = parsePaise(fields.amount)
  if (!amount) throw new Error('Enter an expense greater than zero.')
  if (!validDate(fields.date ?? '') || fields.date > today) throw new Error('Enter an expense date on or before today.')
  if (!Object.hasOwn(categories, fields.category)) throw new Error('Choose an expense category.')
  if (!Object.hasOwn(methods, fields.method)) throw new Error('Choose a payment method.')
  const note = (fields.note ?? '').trim()
  if (note.length > 1000) throw new Error('Keep the expense note to 1,000 characters.')
  return { propertyId, target, date: fields.date, amount, category: fields.category, method: fields.method, note }
}

export function correctionReason(value = '') {
  const reason = value.trim()
  if (!reason || reason.length > 300) throw new Error('Enter a correction reason up to 300 characters.')
  return reason
}

export function createExpenseStore(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY, replaces INTEGER UNIQUE REFERENCES expenses(id), corrected_on TEXT,
    correction_reason TEXT, data TEXT NOT NULL
  );`)
  const insert = db.prepare('INSERT INTO expenses (data, replaces, corrected_on, correction_reason) VALUES (?, ?, ?, ?)')
  const list = db.prepare(`SELECT old.*, next.id AS replaced_by, next.correction_reason AS corrected_reason FROM expenses old
    LEFT JOIN expenses next ON next.replaces = old.id ORDER BY old.id DESC`)
  const correction = db.prepare('SELECT id FROM expenses WHERE replaces = ?')
  const find = db.prepare('SELECT id FROM expenses WHERE id = ?')
  return {
    list: () => list.all().map(row => ({ ...JSON.parse(row.data), id: row.id, replaces: row.replaces,
      replacedBy: row.replaced_by, correctionReason: row.corrected_reason })),
    add: expense => insert.run(JSON.stringify(expense), null, null, null),
    correct(id, expense, reason, today) {
      return transaction(db, () => {
        if (!find.get(id)) throw new Error('Expense does not exist.')
        if (correction.get(id)) throw new Error('This expense already has a replacement.')
        insert.run(JSON.stringify(expense), id, today, reason)
      })
    },
  }
}

export function buildMoney(store, properties, stateAtDate) {
  const locationIndex = new Map(availableLocations(properties).map(item => [item.key, item.label]))
  const propertyIndex = new Map(properties.map(property => [property.id, property.name]))
  const propertyByLocation = new Map(properties.flatMap(property =>
    availableLocations([property]).map(location => [location.key, property.id])))
  const targets = expenseTargets(properties)
  const spent = store.expenses.list().map(expense => {
    const target = targets.find(item => item.propertyId === expense.propertyId && item.key === expense.target)
    const keys = target?.keys ?? (target ? [target.key] : [])
    const states = keys.length ? stateAtDate(expense.date) : null
    const vacant = states && keys.every(key => !states.has(key))
    return { ...expense, label: target?.label ?? propertyIndex.get(expense.propertyId) ?? 'Property unavailable', vacant }
  })
  const received = []
  const refunds = []
  for (const tenant of store.rent.list()) {
    const profile = store.rent.profile(tenant.id)
    const common = { name: tenant.name, label: locationIndex.get(tenant.location) ?? 'Space unavailable',
      propertyId: propertyByLocation.get(tenant.location), href: '/people/' + tenant.id }
    for (const payment of profile.payments) received.push({ ...common, ...payment, kind: 'Rent' })
    if (tenant.deposit) received.push({ ...common, date: tenant.moveIn, amount: tenant.deposit, kind: 'Refundable deposit' })
    for (const entry of profile.deposits) {
      if (entry.refund) refunds.push({ ...common, date: entry.date, amount: entry.refund, method: entry.method, kind: 'Deposit refund' })
    }
  }
  for (const stay of store.stays.list()) {
    const profile = store.stays.profile(stay.id)
    const common = { name: stay.name, label: locationIndex.get(stay.location) ?? 'Space unavailable',
      propertyId: propertyByLocation.get(stay.location), href: '/people/stays/' + stay.id }
    const date = stay.recordedOn ?? stay.checkIn.slice(0, 10)
    if (stay.received) received.push({ ...common, date, amount: stay.received, method: stay.method, kind: 'Hostel stay' })
    if (stay.deposit) received.push({ ...common, date, amount: stay.deposit, kind: 'Refundable deposit' })
    if (stay.settlement?.received) received.push({ ...common, date: stay.settlement.date, method: stay.settlement.paymentMethod,
      amount: stay.settlement.received, kind: 'Hostel stay' })
    for (const entry of profile.deposits) {
      if (entry.refund) refunds.push({ ...common, date: entry.date, amount: entry.refund, method: entry.method, kind: 'Deposit refund' })
    }
  }
  return { targets, spent, received, refunds }
}
