import { depositSummary } from './deposits.mjs'
import { escapeHtml as escape } from './properties.mjs'
import { methods } from './rent.mjs'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const money = value => currency.format(value / 100)

export const depositFields = () => `<label>Deposit refund (₹) <input name="refund" inputmode="decimal" maxlength="12"></label>
<label>Deposit deduction (₹) <input name="deduction" inputmode="decimal" maxlength="12"></label>
<label>Deduction reason <input name="reason" maxlength="300"></label>
<label>Refund method <select name="method"><option value="">Choose if returning money</option>${
  Object.entries(methods).map(([value, name]) => '<option value="' + value + '">' + name + '</option>').join('')
}</select></label>`

export function depositView(original, entries, path, today, closed) {
  if (!original) return ''
  const { balance, status } = depositSummary(original, entries)
  const history = entries.filter(entry => entry.refund || entry.deduction).map(entry =>
    '<li>' + entry.date + (entry.deduction ? ' · Deducted ' + money(entry.deduction) + ' · ' + escape(entry.reason) : '') +
    (entry.refund ? ' · Returned ' + money(entry.refund) + (methods[entry.method] ? ' · ' + methods[entry.method] : '') : '') + '</li>'
  ).join('')
  const canSettle = closed && balance > 0
  return `<section class="empty" id="deposit-history"><h2>Deposit history</h2>
    <p>${status} · Still to return ${money(balance)}</p>
    ${history ? '<ul>' + history + '</ul>' : '<p>No refunds or deductions recorded.</p>'}
    ${canSettle ? `<details><summary>Record refund or deduction</summary><form method="post" action="${path}/deposit">
    <label>Settlement date <input type="date" name="date" required value="${today}"></label>
    ${depositFields()}<button class="primary">Save deposit update</button></form></details>` : ''}</section>`
}
