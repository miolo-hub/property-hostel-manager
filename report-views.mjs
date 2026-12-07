import { escapeHtml as escape } from './properties.mjs'
import { categories } from './money.mjs'
import { money } from './money-views.mjs'
import { csvRows } from './reports.mjs'

const format = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const monthLabel = month => format.format(new Date(month + '-01T00:00:00Z'))

const financial = [
  ['Rent due', 'rentDue'], ['Rent received', 'rentPaid'], ['Rent applied to this month', 'rentApplied'],
  ['Rent still due', 'rentStillDue'], ['Hostel stay payments', 'staysPaid'], ['Expenses paid', 'expensesPaid'],
  ['Vacant-space expenses', 'vacantExpenses'], ['Deposits held', 'deposits'], ['Deposit refunds paid', 'refunds'],
]
const occupancy = [['Occupied spaces', 'occupied'], ['Reserved spaces', 'reserved'], ['Vacant spaces', 'vacant']]

export function renderReport(report, properties, month, propertyId, date) {
  const name = properties.find(property => property.id === propertyId)?.name ?? 'All properties'
  const options = properties.map(property => '<option value="' + property.id + '"' +
    (property.id === propertyId ? ' selected' : '') + '>' + escape(property.name) + '</option>').join('')
  const stats = [...financial.map(([label, key]) => [label, money(report[key])]),
    ...occupancy.map(([label, key]) => [label, report[key]])]
  const summary = stats.map(([label, value]) => '<article><h3>' + label + '</h3><strong>' + value + '</strong></article>').join('')
  const breakdown = [...report.categories].map(([key, amount]) => '<li>' + categories[key] + ' · ' + money(amount) + '</li>').join('')
  const dues = report.dues.filter(due => due.balance > 0).map(due =>
    '<li><a href="' + due.href + '?month=' + month + '">' + escape(due.name) + '</a> · ' +
    escape(due.label) + ' · ' + money(due.balance) + '</li>').join('')
  return `<section class="empty"><h2>Monthly report</h2>
    <form method="get" action="/reports">
    <label>Report month <input name="month" type="month" required value="${month}"></label>
    <label>Property <select name="property"><option value="">All properties</option>${options}</select></label>
    <button class="primary">Show report</button></form>
    <p><a href="/reports.csv?month=${month}&amp;property=${propertyId || ''}">Download spreadsheet (CSV)</a></p></section>
    <section class="empty"><h2>${monthLabel(month)} · ${escape(name)}</h2>
    <p>Rent received follows payment dates. Rent applied follows the month the payment covers. Occupancy and deposits are shown for ${date}.</p>
    <div class="overview">${summary}</div></section>
    <section class="empty"><h2>Expenses by category</h2>${breakdown ? '<ul>' + breakdown + '</ul>' : '<p>No expenses for this month.</p>'}</section>
    <section class="empty"><h2>Unpaid rent</h2>${dues ? '<ul>' + dues + '</ul>' : '<p>No unpaid rent for this month.</p>'}</section>`
}

export function exportReport(report, month, name, date) {
  return csvRows([['Month', month], ['Property', name], ['Snapshot date', date], ['Metric', 'Value'],
    ...financial.map(([label, key]) => [label, (report[key] / 100).toFixed(2)]),
    ...occupancy.map(([label, key]) => [label, report[key]]), ['Expense category', 'Amount (INR)'],
    ...[...report.categories].map(([key, amount]) => [categories[key], (amount / 100).toFixed(2)]),
  ])
}

export function renderHome(report, model, records, attention, reminders, today, hasProperties) {
  const income = model.received.filter(row => !row.voidReason && row.kind !== 'Refundable deposit').map(row => ({
    href: row.href, date: row.date, body: escape(row.name) + ' · ' + row.kind + ' received · ' + money(row.amount),
  }))
  const expenses = model.spent.filter(row => !row.replacedBy).map(row => ({
    href: '/money?tab=spent', date: row.date, body: categories[row.category] + ' expense · ' + escape(row.label) + ' · ' + money(row.amount),
  }))
  const arrivals = records.stays.filter(stay => stay.arrived).map(stay =>
    ({ href: stay.href, date: stay.arrived, body: escape(stay.name) + ' checked in · ' + escape(stay.label) }))
  const activity = [...income, ...expenses, ...arrivals].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
    .map(row => '<li><a href="' + row.href + '">' + row.body + '</a><p>' + row.date + '</p></li>').join('')
  const urgent = attention.slice(0, 12).map(row => `<li><h3>${row.title}</h3>
    <p>${escape(row.name)} · ${escape(row.label)} · ${row.date}${row.balance ? ' · ' + money(row.balance) : ''}</p>
    <a href="${row.href}">${row.action}</a></li>`).join('')
  const stayBalance = records.stays.filter(stay => stay.checkIn.slice(0, 10) <= today).reduce((sum, stay) =>
    sum + stay.total + (stay.settlement?.extra ?? 0) - stay.received - (stay.settlement?.received ?? 0), 0)
  const cards = [
    ['Collected this month', money(report.rentPaid + report.staysPaid), '/money?tab=received'],
    ['Still to collect', money(report.rentStillDue + stayBalance), '/reports?month=' + today.slice(0, 7)],
    ['Expenses this month', money(report.expensesPaid), '/money?tab=spent'],
    ['Occupied / vacant units', report.occupied + ' / ' + report.vacant, '/properties?date=' + today],
  ]
  return `<section class="overview" aria-label="Portfolio summary">${cards.map(([label, value, path]) =>
    '<article><h2><a href="' + path + '">' + label + '</a></h2><strong>' + value + '</strong></article>').join('')}</section>
  ${hasProperties ? '' : `<section class="empty"><h2>Add your first property</h2>
    <p>Start with a rental building, godown or PG hostel.</p><a class="primary" href="/properties#add-property">Go to Properties</a></section>`}
  <section class="empty"><h2>Attention</h2>
    <form method="post" action="/home/reminders">
      <input name="enabled" type="hidden" value="${reminders ? 'off' : 'on'}">
      <button class="primary">Turn reminders ${reminders ? 'off' : 'on'}</button>
    </form>
    ${reminders ? (urgent ? '<ul class="money-rows">' + urgent + '</ul>' : '<p>No urgent items today.</p>') : '<p>Reminders are off.</p>'}
  </section>
  <section class="activity"><h2>Recent activity</h2>${activity ? '<ul class="money-rows">' + activity + '</ul>' : '<p>Payments, expenses and check-ins will appear here.</p>'}</section>`
}
