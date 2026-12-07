import { categories } from './money.mjs'
import { methods } from './rent.mjs'
import { escapeHtml as escape } from './properties.mjs'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
export const money = value => currency.format(value / 100)

function option(value, label, selected, extras = '') {
  return '<option ' + extras + 'value="' + escape(String(value)) + '"' +
    (String(value) === String(selected) ? ' selected' : '') + '>' + escape(label) + '</option>'
}

function expenseForm(properties, targets, action, today, record = {}, correction = false) {
  const propertyOptions = properties.map(property => option(property.id, property.name, record.propertyId)).join('')
  const targetOptions = targets.map(target => option(target.key, target.label, record.target, 'data-property="' + target.propertyId + '" ')).join('')
  const categoryOptions = Object.entries(categories).map(([key, label]) => option(key, label, record.category)).join('')
  const methodOptions = Object.entries(methods).map(([key, label]) => option(key, label, record.method)).join('')
  return `<form method="post" action="${action}" data-expense>
    <label>Property <select name="property" required><option value="">Choose a property</option>${propertyOptions}</select></label>
    <label>Space (optional) <select name="target"><option value="">Whole property</option>${targetOptions}</select></label>
    <label>Category <select name="category">${categoryOptions}</select></label>
    <label>Expense date <input name="date" type="date" required value="${record.date ?? today}"></label>
    <label>Amount (₹) <input name="amount" inputmode="decimal" required maxlength="12" value="${record.amount ? record.amount / 100 : ''}"></label>
    <label>Payment method <select name="method">${methodOptions}</select></label>
    <label>Description (optional) <textarea name="note" maxlength="1000">${escape(record.note ?? '')}</textarea></label>
    ${correction ? '<label>Correction reason <input name="reason" maxlength="300" required></label>' : ''}
    <button class="primary">${correction ? 'Save correction' : 'Save expense'}</button></form>`
}

export function renderMoney(properties, model, tab, today, message = '') {
  const notice = message ? '<p role="alert">' + escape(message) + '</p>' : ''
  const tabs = `<p class="money-tabs"><a href="/money?tab=received"${tab === 'received' ? ' aria-current="page"' : ''}>Money received</a>
    <a href="/money?tab=spent"${tab === 'spent' ? ' aria-current="page"' : ''}>Money spent</a></p>`
  if (tab === 'received') {
    const rent = new Map()
    const receipts = model.received.filter(row => {
      if (row.kind !== 'Rent') return true
      const payment = rent.get(row.id)
      if (payment) {
        payment.amount += row.amount
        payment.months.push(row.month)
      } else {
        rent.set(row.id, { ...row, months: [row.month] })
      }
      return false
    })
    const items = [...receipts, ...rent.values()].sort((a, b) => b.date.localeCompare(a.date)).map(row => `<li>
      <a href="${row.href}">${escape(row.name)}</a> · ${row.kind} · ${money(row.amount)}
      <p>${escape(row.label)} · ${row.date}${row.months ? ' · Covers ' + row.months.join(', ') : ''}${methods[row.method] ? ' · ' + methods[row.method] : ''}</p>
      ${row.voidReason ? '<p>Corrected · ' + escape(row.voidReason) + '</p>' : row.kind === 'Rent' ? `<details><summary>Correct rent payment</summary>
        <form method="post" action="/money/rent/${row.id}/correct"><label>Correction reason <input name="reason" required maxlength="300"></label>
        <p>The original payment stays in history. Record a replacement from the tenant profile.</p><button class="primary">Reverse payment</button></form></details>` : ''}</li>`).join('')
    return `${notice}${tabs}<section class="empty"><h2>Money received</h2>${items ? '<ul class="money-rows">' + items + '</ul>' : '<p>No receipts yet.</p>'}</section>`
  }
  const items = [...model.spent].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map(row => `<li>
    <h3>${categories[row.category]} · ${money(row.amount)}</h3>
    <p>${escape(row.label)} · ${row.date} · ${methods[row.method]}</p>
    ${row.note ? '<p>' + escape(row.note) + '</p>' : ''}
    ${row.vacant ? '<p>Vacant-space cost</p>' : ''}
    ${row.replacedBy ? '<p>Corrected · ' + escape(row.correctionReason) + '</p>' :
      '<details><summary>Correct expense</summary>' + expenseForm(properties, model.targets, '/money/expenses/' + row.id + '/correct', today, row, true) + '</details>'}</li>`).join('')
  const refunds = [...model.refunds].sort((a, b) => b.date.localeCompare(a.date)).map(row =>
    '<li><a href="' + row.href + '">' + escape(row.name) + '</a> · Deposit refund · ' + money(row.amount) +
    '<p>' + escape(row.label) + ' · ' + row.date + (methods[row.method] ? ' · ' + methods[row.method] : '') + '</p></li>').join('')
  return `<script type="module" src="/money-form.mjs"></script>${notice}${tabs}
    <section class="empty"><h2>Record expense</h2>${properties.length ? expenseForm(properties, model.targets, '/money/expenses', today) :
      '<p>Add a property before recording its expenses.</p>'}</section>
    <section class="empty"><h2>Expenses paid</h2>${items ? '<ul class="money-rows">' + items + '</ul>' : '<p>No expenses yet.</p>'}</section>
    <section class="empty"><h2>Deposit refunds</h2>${refunds ? '<ul class="money-rows">' + refunds + '</ul>' : '<p>No refunds yet.</p>'}</section>`
}
