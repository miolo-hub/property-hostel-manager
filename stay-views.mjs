import { escapeHtml as escape } from './properties.mjs'
import { methods } from './rent.mjs'
import { depositFields, depositView } from './deposit-views.mjs'

const moneyFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const money = value => moneyFormat.format(value / 100)
const methodSelect = name => '<label>Stay payment method <select name="' + name + '"><option value="">Choose method</option>' +
  Object.entries(methods).map(([key, title]) => '<option value="' + key + '">' + title + '</option>').join('') + '</select></label>'
const label = { reserved: 'Reserved', occupied: 'Checked in', closed: 'Checked out' }
const amount = (key, title, required = false, value = '') => '<label>' + title + ' <input name="' + key + '" inputmode="decimal" maxlength="12"' + (required ? ' required' : '') + ' value="' + escape(value) + '"></label>'
const time = (key, title, value = '') => '<label>' + title + ' <input name="' + key + '" type="datetime-local" required value="' + escape(value) + '"></label>'
const alert = message => message ? '<p role="alert">' + escape(message) + '</p>' : ''

export function renderStays(stays, locations, fields = {}, message = '', alternatives = []) {
  const old = key => escape(fields[key] ?? '')
  const options = locations.map(location => '<option value="' + location.key + '"' +
    (fields.location === location.key ? ' selected' : '') + '>' + escape(location.label) + '</option>').join('')
  const previous = [...new Map(stays.map(stay => [stay.phone, stay])).values()]
  const guestOptions = previous.map(stay => '<option value="' + escape(stay.phone) + '" data-name="' + escape(stay.name) + '">' + escape(stay.name) + '</option>').join('')
  const history = stays.map(stay =>
    '<li><a href="/people/stays/' + stay.id + '">' + escape(stay.name) + '</a> · ' + stay.checkIn.replace('T', ' ') +
    ' · ' + label[stay.state] + '</li>').join('')
  return `<script type="module" src="/stay-preview.mjs"></script>${alert(message)}
  ${alternatives.length ? '<section class="empty"><h2>Available spaces</h2><ul>' +
    alternatives.map(location => '<li>' + escape(location.label) + '</li>').join('') + '</ul></section>' : ''}
  <p><a href="/people">Monthly tenants and guests</a></p>
  <section class="empty" id="book-stay"><h2>Add hostel stay</h2>
  ${options ? `<form method="post" action="/people/stays" id="stay-form">
    <label>Guest phone <input name="phone" type="tel" list="returning-guests" required maxlength="25" value="${old('phone')}"></label>
    <datalist id="returning-guests">${guestOptions}</datalist>
    <label>Guest name <input name="name" required maxlength="100" value="${old('name')}"></label>
    <label>Room or bed <select name="location" required><option value="">Choose a hostel space</option>${options}</select></label>
    ${time('checkIn', 'Check-in date and time', fields.checkIn)}
    ${time('checkOut', 'Checkout date and time', fields.checkOut)}
    <label>Stay type <select name="stayType"><option value="daily">Daily</option><option value="monthly"${fields.stayType === 'monthly' ? ' selected' : ''}>Monthly</option></select></label>
    ${amount('rate', 'Rate (₹)', true, fields.rate)}
    <output id="stay-total" aria-live="polite">Enter dates and rate to see the total.</output>
    ${amount('received', 'Amount received (₹)', false, fields.received)}${methodSelect('method')}
    ${amount('deposit', 'Refundable deposit (₹)', false, fields.deposit)}
    <label>Notes (optional) <textarea name="notes" maxlength="1000" rows="3">${old('notes')}</textarea></label>
    <button class="primary">Save reservation</button></form>` :
    '<p>Add a room or bed to a <a href="/properties">PG hostel</a> first.</p>'}</section>
  <section class="empty"><h2>Stay history</h2>${history ? '<ul>' + history + '</ul>' : '<p>No stays yet.</p>'}</section>`
}

export function renderStay(stay, location, today, message = '') {
  const path = '/people/stays/' + stay.id
  const settlement = stay.settlement ?? { received: 0, extra: 0, refund: 0, deduction: 0 }
  const balance = stay.total + settlement.extra - stay.received - settlement.received
  return `<p><a href="/people/stays">All hostel stays</a></p>${alert(message)}
  <section class="empty"><h2>${escape(stay.name)}</h2>
    <p>${escape(location)} · ${escape(stay.phone)}</p><p>${label[stay.state]}</p>${stay.state === 'occupied' ? '<p><a class="primary" href="#checkout">Check out guest</a></p>' : ''}
    <p>Check-in ${stay.checkIn.replace('T', ' ')} · Checkout ${stay.checkOut.replace('T', ' ')}</p>
    <p>Stay charge ${money(stay.total)} · Received ${money(stay.received + settlement.received)} · Still due ${money(balance)}</p>
    <p>Refundable deposit ${money(stay.deposit)}</p>
    ${stay.notes ? '<p class="stay-notes">Notes · ' + escape(stay.notes) + '</p>' : ''}
    ${stay.settlement ? '<p>Extra charge ' + money(settlement.extra) + ' · Refund paid ' + money(settlement.refund) +
      ' · Deduction ' + money(settlement.deduction) + (settlement.reason ? ' · ' + escape(settlement.reason) : '') + '</p>' : ''}
    ${stay.state === 'reserved' ? '<form method="post" action="' + path + '/check-in"><button class="primary">Check in guest</button></form>' : ''}
    ${stay.state === 'occupied' ? `<details id="checkout"${message ? ' open' : ''}><summary>Check out guest</summary><p>Complete checkout to free this space.</p><form method="post" action="${path}/check-out">
      ${amount('received', 'Payment at checkout (₹)')}${methodSelect('paymentMethod')}${amount('extra', 'Extra charge (₹)')}

      ${depositFields()}
      <button class="primary">Complete checkout</button></form></details>` : ''}
    ${stay.state !== 'closed' ? `<details><summary>Extend stay</summary><form method="post" action="${path}/extend">
      ${time('checkOut', 'New checkout date and time', stay.checkOut)}<button class="primary">Save new checkout</button></form></details>` : ''}
  </section>${depositView(stay.deposit, stay.deposits, path, today, stay.state === 'closed')}`
}
