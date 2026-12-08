import { dueDate, methods, rentForMonth } from './rent.mjs'
import { escapeHtml as escape } from './properties.mjs'
import { depositFields, depositView } from './deposit-views.mjs'

const formatMoney = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const money = paise => formatMoney.format(paise / 100)
const formatMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthLabel = month => formatMonth.format(new Date(month + '-01T00:00:00Z'))
const methodOptions = Object.entries(methods).map(([key, label]) => '<option value="' + key + '">' + label + '</option>').join('')
const dateInput = (name, label, value) => '<label>' + label + ' <input type="date" name="' + name + '" required value="' + value + '"></label>'
const amountInput = (name, label, required = false) => '<label>' + label + ' <input name="' + name + '" inputmode="decimal" maxlength="12"' + (required ? ' required' : '') + '></label>'
const alert = message => message ? '<p role="alert">' + escape(message) + '</p>' : ''

function contactFields(tenant = {}) {
  return `<label>Phone <input type="tel" name="phone" required maxlength="25" value="${escape(tenant.phone ?? '')}"></label>
    <label>Parent or guardian phone (optional) <input type="tel" name="guardianPhone" maxlength="25" value="${escape(tenant.guardianPhone ?? '')}"></label>
    <label>Aadhaar last four digits (optional) <input name="aadhaarLastFour" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" value="${escape(tenant.aadhaarLastFour ?? '')}"></label>
    <label>Office address (optional) <textarea name="officeAddress" maxlength="500" rows="2">${escape(tenant.officeAddress ?? '')}</textarea></label>`
}


export function renderPeople(tenants, locations, today, message, { properties, propertyId, unpaid, month, scopedTenants }) {
  const names = new Map(locations.map(location => [location.key, location.label]))
  const taken = new Set(scopedTenants.filter(tenant => !tenant.movedOut).map(tenant => tenant.location))
  const options = locations.filter(location => !taken.has(location.key))
    .map(({ key, label, propertyId: owner }) => '<option data-property="' + owner + '" value="' + key + '">' +
      escape(label) + '</option>').join('')
  const list = tenants.map(tenant =>
    '<li><a href="/people/' + tenant.id + (unpaid ? '?month=' + month : '') + '">' + escape(tenant.name) + '</a> · ' + escape(names.get(tenant.location) ?? 'Space unavailable') + (unpaid ? ' · Still due ' + money(tenant.due) : '') + '</li>'
  ).join('')
  const propertyOptions = properties.map(property => '<option value="' + property.id + '"' +
    (property.id === propertyId ? ' selected' : '') + '>' + escape(property.name) + '</option>').join('')
  const selected = propertyId || (properties.length === 1 ? properties[0].id : 0)
  const bookingProperties = properties.map(property => '<option value="' + property.id + '"' +
    (property.id === selected ? ' selected' : '') + '>' + escape(property.name) + '</option>').join('')
  const filters = `<form class="property-filter" method="get" action="/people">
    <label>Property or hostel <select name="property"><option value="">All properties</option>${propertyOptions}</select></label>
    <label>Rent status <select name="rent"><option value="">Everyone</option><option value="unpaid"${unpaid ? ' selected' : ''}>Unpaid rent</option></select></label>
    <label>Rent month <input name="month" type="month" value="${month}" required></label>
    <button class="primary">Apply filters</button></form>`
  const form = options ? `<form method="post" action="/people" data-tenant-form>
    <label>Name <input name="name" required maxlength="100" autocomplete="name"></label>
    ${contactFields()}
    <label>Property or hostel <select name="propertyId" required><option value="">Choose a property or hostel</option>${bookingProperties}</select></label>
    <label>Unit, room or bed <select name="location" required><option value="">Choose a vacant space</option>${options}</select></label>
    <label>Joining date (optional) <input type="date" name="moveIn">
      <small>If the date is unknown, rent tracking starts today.</small></label>
    ${amountInput('rent', 'Monthly rent (₹)', true)}
    <label>Rent due day <input name="dueDay" type="number" min="1" max="31" value="5" required></label>
    ${amountInput('deposit', 'Refundable deposit (₹)')}
    <label>Notes (optional) <textarea name="notes" maxlength="1000"></textarea></label>
    <details><summary>Rent already paid in advance</summary>
    <label>Future month <input type="month" name="advanceMonth"></label>
    ${amountInput('advanceAmount', 'Advance amount (₹)')}
    <label>Advance payment method <select name="advanceMethod">${methodOptions}</select></label>
    </details><button class="primary">Save tenant</button>
  </form>` : '<p>Add a vacant unit, room or bed in <a href="/properties">Properties</a> first.</p>'
  return `${alert(message)}<div class="screen-tools people-tools">
    <a class="primary" href="#add-person">Add tenant</a><a class="secondary" href="/people/stays">Hostel stays</a></div>
    <section class="empty"><h2>${unpaid ? 'Unpaid rent' : 'Tenants and guests'}</h2>${filters}${list ? '<ul class="people-list">' + list + '</ul>' : (unpaid ? '<p>No unpaid rent for this selection.</p>' : '<p>No tenants or monthly guests in this selection.</p>')}</section>
    <details class="empty add-card" id="add-person"${message || !tenants.length ? ' open' : ''}>
    <summary>Add monthly tenant or guest</summary>${form}</details>`
}

export function renderTenant(tenant, location, month, today, message) {
  const path = '/people/' + tenant.id
  const joiningDate = tenant.joiningDate ?? tenant.moveIn
  const rent = tenant.movedOut && month > tenant.movedOut.slice(0, 7) ? 0 : rentForMonth(tenant.terms, month)
  const paid = tenant.payments.filter(payment => payment.month === month && !payment.voidReason).reduce((sum, payment) => sum + payment.amount, 0)
  const rows = tenant.payments.map(payment => `<li>${monthLabel(payment.month)} · ${money(payment.amount)} ·
    ${methods[payment.method]} · ${payment.date}${payment.month > payment.date.slice(0, 7) ? ' · Rent paid in advance' : ''}</li>`).join('')
  const paymentForm = `<form method="post" action="${path}/payments">
    ${dateInput('date', 'Payment date', today)}
    <label>Method <select name="method">${methodOptions}</select></label>
    <label>Month covered <input name="month" type="month" required value="${month}"></label>
    ${amountInput('amount', 'Amount for this month (₹)', true)}
    <details><summary>Cover more months</summary>
    <label>Second month <input name="secondMonth" type="month"></label>
    ${amountInput('secondAmount', 'Amount for second month (₹)')}
    <label>Third month <input name="thirdMonth" type="month"></label>
    ${amountInput('thirdAmount', 'Amount for third month (₹)')}
    </details><button class="primary">Save payment</button></form>`
  return `${alert(message)}<p><a href="/people">All tenants and guests</a></p>
  <section class="empty"><h2>${escape(tenant.name)}</h2>
  <p>${escape(location ?? 'Space unavailable')} · ${escape(tenant.phone)}</p>
  ${tenant.guardianPhone ? '<p>Parent or guardian phone · ' + escape(tenant.guardianPhone) + '</p>' : ''}
  ${tenant.aadhaarLastFour ? '<p>Aadhaar ending ' + escape(tenant.aadhaarLastFour) + '</p>' : ''}
  ${tenant.officeAddress ? '<p class="tenant-office-address">Office address · ' + escape(tenant.officeAddress) + '</p>' : ''}
  <details id="tenant-details"><summary>Edit tenant details</summary>
    <form method="post" action="${path}/contact?month=${month}">
      <label>Name <input name="name" required maxlength="100" value="${escape(tenant.name)}"></label>
      ${contactFields(tenant)}
      <label>Notes (optional) <textarea name="notes" maxlength="1000">${escape(tenant.notes ?? '')}</textarea></label>
      <button class="primary">Save details</button></form></details>
  <div class="profile-actions"><a class="primary" href="#record-payment">Record payment</a>
  ${tenant.movedOut ? '<a class="secondary" href="/properties?status=available">View availability</a>' : '<a class="secondary" href="#move-out">Move out</a>'}</div>
    <p>${joiningDate ? 'Joining date ' + joiningDate : 'Joining date not recorded'}${tenant.movedOut ? ' · Moved out ' + tenant.movedOut : ''}</p>
  ${joiningDate !== tenant.moveIn ? '<p>Rent tracking starts ' + tenant.moveIn + '.</p>' : ''}
  <p>Refundable deposit ${tenant.depositUnknown ? 'not recorded' : money(tenant.deposit)}</p>
  <details id="tenancy-details"><summary>Edit joining date and refundable deposit</summary>
    <form method="post" action="${path}/tenancy-details?month=${month}">
      <label>Joining date (optional) <input type="date" name="joiningDate" value="${joiningDate}"></label>
      <label>Refundable deposit collected (₹) <input name="deposit" inputmode="decimal" maxlength="12" value="${tenant.depositUnknown ? '' : (tenant.deposit / 100).toFixed(2)}"></label>
      <small>Leave unknown values blank. Changing the joining date leaves the rent tracking start and payment history intact.</small>
      <button class="primary">Save joining date and deposit</button>
    </form></details>
  ${tenant.notes ? '<p>' + escape(tenant.notes) + '</p>' : ''}
  <form method="get" action="${path}"><label>Show rent month <input name="month" type="month" value="${month}" required></label>
  <button class="primary">View month</button></form>
  <h3>${monthLabel(month)}</h3>
  <p>${rent ? 'Due ' + dueDate(month, tenant.dueDay, tenant.moveIn) + ' · Rent ' + money(rent) +
    ' · Paid ' + money(paid) + ' · ' + (rent === paid ? 'Paid up' : 'Still due ' + money(rent - paid)) : 'No rent scheduled'}</p></section>
  <section class="empty" id="record-payment"><h2>Record rent payment</h2>${paymentForm}${tenant.movedOut ? '' : '<p><a href="#advance-rent">Record advance rent</a></p>'}</section>
  ${tenant.movedOut ? '' : `<section class="empty"><details id="advance-rent"><summary>Record advance rent</summary>
    <form method="post" action="${path}/advance">
      ${dateInput('date', 'Date received', today)}
      <label>Month covered <input name="month" type="month" required></label>
      ${amountInput('amount', 'Advance rent amount (₹)', true)}
      <label>Method <select name="method">${methodOptions}</select></label>
      <button class="primary">Save advance rent</button>
    </form></details></section>`}
  <section class="empty" id="payment-history"><h2>Payment history</h2>${rows ? '<ul>' + rows + '</ul>' : '<p>No payments yet.</p>'}</section>
  ${depositView(tenant.deposit, tenant.deposits, path, today, Boolean(tenant.movedOut))}
  ${tenant.movedOut ? '' : `<section class="empty"><details id="move-out"${message ? ' open' : ''}><summary>Move out</summary><p>Confirm the move-out to make this space available from that date.</p>
  <form method="post" action="${path}/move-out">${dateInput('date', 'Move-out date', today)}
  ${depositFields()}<button class="primary">Confirm move-out</button></form></details></section>
  <section class="empty"><details><summary>Change rent for a future month</summary>
  <form method="post" action="${path}/rent"><label>Effective month <input type="month" name="month" required></label>
  ${amountInput('rent', 'New monthly rent (₹)', true)}<button class="primary">Save new rent</button></form></details></section>`}`
}
