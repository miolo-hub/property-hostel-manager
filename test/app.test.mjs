import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../server.mjs'

let server, base
before(async () => {
  server = createApp({ today: () => '2026-12-07' })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  base = 'http://127.0.0.1:' + server.address().port
})
after(() => new Promise(resolve => server.close(resolve)))

test('Home has the five owner sections and meaningful empty-state actions', async () => {
  const response = await fetch(base)
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /name="viewport"/)
  assert.match(html, /aria-current="page">Home/)
  for (const section of ['Properties', 'People', 'Money', 'Reports']) {
    assert.match(html, new RegExp('>' + section + '</a>'))
  }
  assert.match(html, /Add your first property/)
  assert.match(html, /Collected this month/)
  assert.match(html, /Still to collect/)
  assert.match(html, /Expenses this month/)
  assert.match(html, /Occupied \/ vacant units/)
})

test('navigation destinations work on direct visits', async () => {
  for (const path of ['properties', 'people', 'money', 'reports']) {
    const response = await fetch(base + '/' + path)
    assert.equal(response.status, 200)
    assert.match(await response.text(), new RegExp('href="/' + path + '" aria-current="page"'))
  }
})

test('stylesheet is served and unknown routes return 404', async () => {
  const css = await fetch(base + '/app.css')
  assert.match(css.headers.get('content-type'), /text\/css/)
  assert.match(await css.text(), /@media/)
  assert.equal((await fetch(base + '/unknown')).status, 404)
  assert.equal((await fetch(base, { method: 'POST' })).status, 405)
})

test('property and space forms save records and escape user text', async () => {
  const post = (path, fields) => fetch(base + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  })
  const property = await post('/properties', { name: '<Sai PG>', type: 'hostel', tracking: 'bed' })
  assert.equal(property.status, 303)
  const space = await post('/properties/1/spaces', { name: '101', bedCount: '2' })
  assert.equal(space.status, 303)
  const html = await (await fetch(base + '/properties')).text()
  assert.match(html, /&lt;Sai PG&gt;/)
  assert.match(html, /Bed 2 · Vacant/)
  assert.equal((await post('/properties/1/spaces', { name: '102', bedCount: '0' })).status, 400)
  assert.equal((await post('/properties/999/spaces', { name: '102', bedCount: '1' })).status, 404)
})

test('cross-origin forms cannot modify local property records', async () => {
  const response = await fetch(base + '/properties', {
    method: 'POST', redirect: 'manual', headers: { Origin: 'https://example.org' },
    body: new URLSearchParams({ name: 'Unwanted property', type: 'godown' }),
  })
  assert.equal(response.status, 403)
  assert.doesNotMatch(await (await fetch(base + '/properties')).text(), /Unwanted property/)
})

test('a hostel flat groups beds and vacancies by named area', async () => {
  const post = (path, fields) => fetch(base + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  })
  assert.equal((await post('/properties', { name: 'Apartment PG', type: 'hostel', tracking: 'flat' })).status, 303)
  const page = await (await fetch(base + '/properties')).text()
  const [, propertyPath] = page.match(/action="(\/properties\/\d+\/spaces)"[^>]*>\s*<label>Flat name/)
  assert.equal((await post(propertyPath, { name: '101' })).status, 303)
  const flatPage = await (await fetch(base + '/properties')).text()
  const [, areasPath] = flatPage.match(/action="(\/properties\/\d+\/spaces\/\d+\/areas)"/)
  for (const [name, bedCount] of [['Hall', '2'], ['Bedroom 1', '3'], ['Bedroom 2', '1'], ['Kitchen', '1']]) {
    assert.equal((await post(areasPath, { name, bedCount })).status, 303)
  }
  assert.equal((await post(areasPath, { name: 'hALL', bedCount: '2' })).status, 400)
  assert.equal((await post(areasPath, { name: 'Balcony', bedCount: '0' })).status, 400)
  const propertyHtml = await (await fetch(base + '/properties')).text()
  for (const label of ['Hall', 'Bedroom 1', 'Bedroom 2', 'Kitchen']) assert.match(propertyHtml, new RegExp(label))
  assert.match(propertyHtml, /2 \/ 2 vacant/)
  assert.match(propertyHtml, /3 \/ 3 vacant/)
  for (const suggestion of ['Hall', 'Bedroom 1', 'Bedroom 2', 'Kitchen']) {
    assert.match(propertyHtml, new RegExp('data-area-name="' + suggestion + '"'))
  }
  assert.match(propertyHtml, /href="\/properties\?status=available">Available/)
  assert.match(await (await fetch(base)).text(), /0 \/ 9<\/strong>/)
})

test('monthly tenant and payment forms enforce occupancy and preserve allocations', async () => {
  const post = (path, fields) => fetch(base + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  })
  assert.equal((await post('/properties', { name: 'Monthly Building', type: 'building' })).status, 303)
  const propertyPage = await (await fetch(base + '/properties')).text()
  const [, propertyPath] = propertyPage.match(/Monthly Building<\/h2>[\s\S]*?action="(\/properties\/\d+\/spaces)"/)
  assert.equal((await post(propertyPath, { name: 'House 201' })).status, 303)
  const people = await (await fetch(base + '/people')).text()
  const [, location] = people.match(/value="([^"]+)">Monthly Building · House 201<\/option>/)
  assert.match(people, /Property or hostel[\s\S]*name="propertyId"/)
  assert.match(people, new RegExp('data-property="3" value="' + location + '"'))
  const tenant = { name: 'Ravi', phone: '9876543210', guardianPhone: '9000000011', aadhaarLastFour: '4321', officeAddress: 'Tech Park <Block A>', location, moveIn: '2026-11-15', rent: '8000', dueDay: '5', deposit: '12000' }
  assert.equal((await post('/people', { ...tenant, propertyId: '2' })).status, 400)
  const created = await post('/people', { ...tenant, propertyId: '3' })
  assert.equal(created.status, 303)
  assert.equal((await post('/people', { ...tenant, name: 'Anu' })).status, 409)
  const pagePath = created.headers.get('location')
  const payment = { date: '2026-11-20', method: 'upi', month: '2026-11', amount: '3000' }
  assert.equal((await post(pagePath + '/payments', payment)).status, 303)
  const partial = await (await fetch(base + pagePath + '?month=2026-11')).text()
  assert.match(partial, /Paid ₹3,000 · Still due ₹5,000/)
  assert.equal((await post(pagePath + '/payments', { ...payment, amount: '5000', secondMonth: '2026-12', secondAmount: '8001' })).status, 400)
  assert.match(await (await fetch(base + pagePath + '?month=2026-11')).text(), /Still due ₹5,000/)
  assert.equal((await post(pagePath + '/payments', { ...payment, amount: '5000', secondMonth: '2026-12', secondAmount: '8000' })).status, 303)
  assert.equal((await post(pagePath + '/payments', { ...payment, amount: '1' })).status, 400)
  const profile = await (await fetch(base + pagePath + '?month=2026-12')).text()
  assert.match(profile, /Paid up/)
  assert.match(profile, /Refundable deposit[\s\S]*₹12,000/)
  assert.match(profile, /December 2026[\s\S]*₹8,000/)
  assert.match(profile, /Rent paid in advance/)
  assert.doesNotMatch(profile, />Anu</)
  const occupiedListing = await (await fetch(base + '/properties')).text()
  assert.match(occupiedListing, /House 201<\/strong> · Occupied/)
  assert.match(occupiedListing, new RegExp('href="' + pagePath + '#move-out"'))
  const tenantPage = await (await fetch(base + pagePath)).text()
  assert.match(tenantPage, /href="#move-out">Move out/)
  assert.match(tenantPage, /id="move-out"/)
  assert.match(tenantPage, /Parent or guardian phone[\s\S]*9000000011/)
  assert.match(tenantPage, /Aadhaar ending 4321/)
  assert.match(tenantPage, /Tech Park &lt;Block A&gt;/)
  assert.equal((await post(pagePath + '/contact', { phone: '9876543210', officeAddress: 'x'.repeat(501) })).status, 400)
  assert.equal((await post(pagePath + '/contact', { phone: '9876543210', aadhaarLastFour: '123456789012' })).status, 400)
  assert.equal((await post(pagePath + '/contact', { phone: '9876543210', guardianPhone: 'abc' })).status, 400)
  assert.equal((await post(pagePath + '/contact', { phone: '9876543210', guardianPhone: '9000000022', aadhaarLastFour: '0057', officeAddress: 'Office Tower B' })).status, 303)
  const edited = await (await fetch(base + pagePath)).text()
  assert.match(edited, /Aadhaar ending 0057/)
  assert.match(edited, /9000000022/)
  assert.match(edited, /Office Tower B/)
  assert.doesNotMatch(edited, /Tech Park/)
  assert.equal((await post(pagePath + '/contact', { phone: '9876543210', guardianPhone: '9000000022', aadhaarLastFour: '0057', officeAddress: '' })).status, 303)
  assert.doesNotMatch(await (await fetch(base + pagePath)).text(), /Office Tower B/)
  assert.match(edited, /Payment history[\s\S]*₹3,000/)
  assert.match(edited, /Edit tenant details/)
  const details = { phone: '9876543210', guardianPhone: '9000000022', aadhaarLastFour: '0057', name: 'Ravi Kumar', notes: 'Updated tenant notes' }
  assert.equal((await post(pagePath + '/contact', { ...details, name: '' })).status, 400)
  assert.equal((await post(pagePath + '/contact', details)).status, 303)
  const renamed = await (await fetch(base + pagePath)).text()
  assert.match(renamed, /Ravi Kumar/)
  assert.match(renamed, /Updated tenant notes/)
  assert.match(renamed, /Payment history[\s\S]*₹3,000/)
  assert.match(await (await fetch(base)).text(), /1 \/ 9<\/strong>/)
  const revisionMonth = '2027-02'
  assert.equal((await post(pagePath + '/rent', { month: revisionMonth, rent: '9000' })).status, 303)
  assert.match(await (await fetch(base + pagePath + '?month=' + revisionMonth)).text(), /Rent ₹9,000/)
  assert.match(await (await fetch(base + pagePath + '?month=2026-11')).text(), /Rent ₹8,000/)
})

test('a flat bed keeps its own occupancy and accepts move-in advance rent', async () => {
  const post = (path, fields) => fetch(base + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  })
  const people = await (await fetch(base + '/people')).text()
  const [, location] = people.match(/value="([^"]+)">Apartment PG · 101 · Hall · Bed 1<\/option>/)
  const record = {
    name: 'Anu', phone: '9876543210', location, moveIn: '2026-12-07', rent: '5000', dueDay: '31',
    advanceAmount: '1500.50', advanceMonth: '2027-01', advanceMethod: 'cash',
  }
  const created = await post('/people', record)
  assert.equal(created.status, 303)
  const profile = await (await fetch(base + created.headers.get('location') + '?month=2027-01')).text()
  assert.match(profile, /Paid ₹1,500\.5 · Still due ₹3,499\.5/)
  assert.match(profile, /Rent paid in advance/)
  const properties = await (await fetch(base + '/properties')).text()
  assert.match(properties, /Hall <small>1 \/ 2 vacant<\/small>[\s\S]*?Bed 1 · Occupied <a[^>]+>Move out · Anu<\/a><\/li><li>Bed 2 · Vacant/)
  assert.match(properties, /Bedroom 1 <small>3 \/ 3 vacant<\/small>/)
  const filtered = await (await fetch(base + '/properties?property=2&status=available&date=2026-12-07')).text()
  assert.match(filtered, /Apartment PG<\/h2>/)
  assert.doesNotMatch(filtered, /Monthly Building<\/h2>/)
  assert.match(filtered, /Hall[\s\S]*Bed 2 · Vacant/)
  assert.doesNotMatch(filtered, /Bed 1 · Occupied/)
  assert.match(filtered, /href="\/people\?property=2&amp;rent=unpaid&amp;month=2026-12"/)
  const unpaid = await (await fetch(base + '/people?property=2&rent=unpaid&month=2026-12')).text()
  assert.match(unpaid, /Anu<\/a>[\s\S]*Still due ₹5,000/)
  assert.doesNotMatch(unpaid, />Ravi<\/a>/)
})

test('hostel stays reserve a particular flat bed and prevent overlaps', async () => {
  const post = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', body: new URLSearchParams(fields) })
  const options = await (await fetch(base + '/people/stays')).text()
  const [, bed] = options.match(/value="([^"]+)">Apartment PG · 101 · Hall · Bed 2<\/option>/)
  const booking = {
    name: 'Maya', phone: '9000000000', notes: 'Arrives after <8 pm>', location: bed, checkIn: '2026-12-07T14:00',
    checkOut: '2026-12-08T11:00', stayType: 'daily', rate: '700', received: '200', deposit: '500',
  }
  const reservation = await post('/people/stays', booking)
  assert.equal(reservation.status, 303)
  assert.match(options, /Notes \(optional\)/)
  assert.match(await (await fetch(base + reservation.headers.get('location'))).text(), /Arrives after &lt;8 pm&gt;/)
  const path = reservation.headers.get('location')
  assert.match(await (await fetch(base + path)).text(), /₹700[\s\S]*Still due ₹500/)
  const after = await post('/people/stays', { ...booking, name: 'Later guest', checkIn: '2026-12-08T11:00', checkOut: '2026-12-09T10:00' })
  assert.equal(after.status, 303)
  assert.equal((await post(path + '/extend', { checkOut: '2026-12-08T11:01' })).status, 409)
  assert.equal((await post(path + '/extend', { checkOut: '2026-12-08T11:00' })).status, 400)
  const occupiedBed = bed.slice(0, -1) + '1'
  assert.equal((await post('/people/stays', { ...booking, location: occupiedBed })).status, 409)
  assert.equal((await post('/people', {
    name: 'Future monthly tenant', phone: '9000000001', location: bed, moveIn: '2026-12-08', rent: '5000', dueDay: '5',
  })).status, 409)
  const conflict = await post('/people/stays', { ...booking, name: 'Other guest' })
  assert.equal(conflict.status, 409)
  const rejectedBooking = await conflict.text()
  assert.match(rejectedBooking, /Available spaces[\s\S]*Bedroom 1/)
  assert.match(rejectedBooking, /Arrives after &lt;8 pm&gt;/)
  const availability = await (await fetch(base + '/properties?date=2026-12-07&status=reserved')).text()
  assert.match(availability, /Hall[\s\S]*Bed 2 · Reserved/)
  assert.doesNotMatch(availability, /Bed 1 · Occupied/)
  assert.match(await (await fetch(base + '/properties?date=2026-12-08&status=checkout')).text(), /Bed 2 · Checkout due/)
  assert.equal((await post(path + '/check-in', {})).status, 303)
  const checkedInListing = await (await fetch(base + '/properties?date=2026-12-07')).text()
  assert.match(checkedInListing, /Bed 2 · Occupied/)
  assert.match(checkedInListing, new RegExp('href="' + path + '#checkout"'))
  assert.equal((await post(path + '/check-out', { received: '500' })).status, 303)
  assert.match(await (await fetch(base + path)).text(), /Checked out[\s\S]*Still due ₹0/)
  assert.equal((await post(path + '/deposit', { date: '2026-12-07', refund: '300', method: 'upi' })).status, 303)
  assert.match(await (await fetch(base + path)).text(), /Partly returned · Still to return ₹200/)
  assert.equal((await post(path + '/deposit', { date: '2026-12-07', refund: '200', method: 'cash' })).status, 303)
  assert.match(await (await fetch(base + path)).text(), /Fully returned · Still to return ₹0/)
  assert.match(await (await fetch(base + '/properties?date=2026-12-07')).text(), /Bed 2 · Vacant/)
})

test('move-out frees the unit and preserves deposit, deductions and refund history', async () => {
  const post = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', body: new URLSearchParams(fields) })
  const list = await (await fetch(base + '/people')).text()
  const [, path] = list.match(/href="(\/people\/\d+)">Ravi Kumar<\/a>/)
  const date = '2026-12-07'
  assert.equal((await post(path + '/move-out', { date, refund: '4000', deduction: '2000', reason: 'Repairs', method: 'upi' })).status, 303)
  let profile = await (await fetch(base + path)).text()
  assert.match(profile, /Moved out[\s\S]*Refundable deposit[\s\S]*₹12,000/)
  assert.match(profile, /Partly returned[\s\S]*Still to return ₹6,000/)
  assert.match(profile, /Repairs/)
  assert.match(profile, /Payment history[\s\S]*₹3,000/)
  assert.match(await (await fetch(base + '/properties')).text(), /House 201<\/strong> · Vacant/)
  assert.equal((await post(path + '/deposit', { date, refund: '6001', method: 'cash' })).status, 400)
  assert.equal((await post(path + '/deposit', { date, deduction: '1' })).status, 400)
  assert.equal((await post(path + '/deposit', { date, refund: '6000', method: 'cash' })).status, 303)
  profile = await (await fetch(base + path)).text()
  assert.match(profile, /Fully returned[\s\S]*Still to return ₹0/)
  assert.match(profile, /₹4,000[\s\S]*₹6,000/)
  assert.match(await (await fetch(base + path + '?month=2027-01')).text(), /No rent scheduled/)
})

test('Money records vacant-unit expenses, shared expenses and audit history', async () => {
  const post = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', body: new URLSearchParams(fields) })
  const page = await (await fetch(base + '/money')).text()
  const [, property] = page.match(/value="(\d+)">Monthly Building<\/option>/)
  const [, target] = page.match(/value="([^"]+)">Monthly Building · House 201<\/option>/)
  const details = { property, target, date: '2026-12-07', amount: '1250.50', category: 'electricity', method: 'upi', note: 'Repair meter' }
  assert.equal((await post('/money/expenses', details)).status, 303)
  assert.equal((await post('/money/expenses', { ...details, amount: '800', target: '', category: 'groceries', note: 'Shared supplies' })).status, 303)
  assert.equal((await post('/money/expenses', { ...details, property: '999' })).status, 400)
  const entries = await (await fetch(base + '/money?tab=spent')).text()
  assert.match(entries, /Repair meter[\s\S]*Vacant-space cost/)
  assert.match(entries, /Shared supplies/)
  const [, correction] = entries.match(/Repair meter[\s\S]*?action="(\/money\/expenses\/\d+\/correct)"/)
  assert.equal((await post(correction, { ...details, amount: '1000', reason: 'Wrong amount' })).status, 303)
  const corrected = await (await fetch(base + '/money?tab=spent')).text()
  assert.match(corrected, /₹1,000/)
  assert.match(corrected, /Corrected · Wrong amount/)
  const income = await (await fetch(base + '/money?tab=received')).text()
  assert.match(income, /Ravi[\s\S]*Rent/)
  assert.match(income, /Refundable deposit/)
})

test('correcting a rent payment reopens its balance and preserves the original history', async () => {
  const income = await (await fetch(base + '/money?tab=received')).text()
  const [, tenantPath] = income.match(/href="(\/people\/\d+)">Anu<\/a> · Rent/)
  const [, path] = income.match(/action="(\/money\/rent\/\d+\/correct)"/)
  const post = () => fetch(base + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ reason: 'Duplicate entry' }),
  })
  assert.equal((await post()).status, 303)
  assert.equal((await post()).status, 400)
  assert.match(await (await fetch(base + '/money?tab=received')).text(), /Corrected · Duplicate entry/)
  assert.match(await (await fetch(base + tenantPath + '?month=2027-01')).text(), /Paid ₹0 · Still due ₹5,000/)
})

test('monthly reports keep dues, cash, deposits and corrected vacancy expenses separate', async () => {
  const reports = await (await fetch(base + '/reports?month=2026-12')).text()
  assert.match(reports, /December 2026/)
  assert.match(reports, /Rent due<\/h3><strong>₹13,000/)
  assert.match(reports, /Rent still due<\/h3><strong>₹5,000/)
  assert.match(reports, /Hostel stay payments<\/h3><strong>₹900/)
  assert.match(reports, /Expenses paid<\/h3><strong>₹1,800/)
  assert.match(reports, /Vacant-space expenses<\/h3><strong>₹1,000/)
  assert.match(reports, /Deposit refunds paid<\/h3><strong>₹10,500/)
  const propertyUrl = reports.match(/value="(\d+)">Monthly Building<\/option>/)[1]
  const specific = await (await fetch(base + '/reports?month=2026-12&property=' + propertyUrl)).text()
  assert.match(specific, /Rent due<\/h3><strong>₹8,000/)
  assert.match(specific, /Rent still due<\/h3><strong>₹0/)
  const exported = await fetch(base + '/reports.csv?month=2026-12&property=' + propertyUrl)
  assert.match(exported.headers.get('content-type'), /text\/csv/)
  assert.match(await exported.text(), /"Rent due","8000\.00"/)
  const home = await (await fetch(base)).text()
  assert.match(home, /Attention/)
  assert.match(home, /Reservation starting soon[\s\S]*Later guest/)
  assert.match(home, /Recent activity/)
  const toggled = await fetch(base + '/home/reminders', {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ enabled: 'off' }),
  })
  assert.equal(toggled.status, 303)
  const quietHome = await (await fetch(base)).text()
  assert.match(quietHome, /Reminders are off/)
  assert.doesNotMatch(quietHome, /Reservation starting soon/)
})

test('flat and area names can be corrected without deleting recorded history', async () => {
  const post = (path, fields) => fetch(base + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
  })
  const flat = '/properties/2/spaces/2/manage'
  const hall = '/properties/2/spaces/2/areas/1/manage'
  assert.equal((await post(flat, { operation: 'rename', name: 'Flat 201' })).status, 303)
  assert.equal((await post(hall, { operation: 'rename', name: 'Living room' })).status, 303)
  const listing = await (await fetch(base + '/properties')).text()
  assert.match(listing, /Flat 201/)
  assert.match(listing, /Living room/)
  assert.match(listing, /Move out · Anu/)
  assert.equal((await post(hall, { operation: 'delete', confirmed: 'yes' })).status, 409)
  assert.equal((await post(flat, { operation: 'delete', confirmed: 'yes' })).status, 409)
  assert.equal((await post('/properties/1/spaces/2/manage', { operation: 'rename', name: 'Wrong property' })).status, 404)

  const created = await post('/properties/2/spaces', { name: 'Temporary flat' })
  const flatId = created.headers.get('location').split('#add-area-')[1]
  const path = '/properties/2/spaces/' + flatId
  assert.equal((await post(path + '/areas', { name: 'Temporary area', bedCount: '1' })).status, 303)
  const current = await (await fetch(base + '/properties')).text()
  const [, areaPath] = current.match(new RegExp('action="(' + path + '/areas/\\d+/manage)"'))
  assert.equal((await post(areaPath, { operation: 'delete' })).status, 400)
  assert.equal((await post(areaPath, { operation: 'delete', confirmed: 'yes' })).status, 303)
  assert.doesNotMatch(await (await fetch(base + '/properties')).text(), /Temporary area/)
  assert.equal((await post(path + '/manage', { operation: 'delete', confirmed: 'yes' })).status, 303)
  assert.doesNotMatch(await (await fetch(base + '/properties')).text(), /Temporary flat/)
  const withExpense = await post('/properties/2/spaces', { name: 'Flat with an expense' })
  const expenseFlat = withExpense.headers.get('location').split('#add-area-')[1]
  assert.equal((await post('/money/expenses', { property: '2', target: 'space:' + expenseFlat,
    date: '2026-12-07', amount: '500', category: 'repairs', method: 'cash' })).status, 303)
  assert.equal((await post('/properties/2/spaces/' + expenseFlat + '/manage', { operation: 'delete', confirmed: 'yes' })).status, 409)
})

test('unknown joining date and deposit can be filled in without changing rent history', async () => {
  const post = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', body: new URLSearchParams(fields) })
  assert.match(await (await fetch(base + '/people')).text(), /Joining date \(optional\) <input type="date" name="moveIn">/)
  const tenant = await post('/people', { name: 'Existing tenant', phone: '9000000050', location: '1/bed/1',
    propertyId: '1', moveIn: '', deposit: '', rent: '5000', dueDay: '7' })
  assert.equal(tenant.status, 303)
  const path = tenant.headers.get('location')
  let profile = await (await fetch(base + path)).text()
  assert.match(profile, /Joining date not recorded/)
  assert.match(profile, /Refundable deposit not recorded/)
  assert.equal((await post(path + '/payments', { date: '2026-12-07', method: 'cash', month: '2026-12', amount: '1000' })).status, 303)
  assert.equal((await post(path + '/tenancy-details', { joiningDate: '2026-10-15', deposit: '4000' })).status, 303)
  assert.equal((await post(path + '/advance', { date: '2026-12-07', month: '2027-01', method: 'upi', amount: '500' })).status, 303)
  assert.equal((await post(path + '/advance', { date: '2026-12-07', month: '2026-12', method: 'upi', amount: '100' })).status, 400)
  profile = await (await fetch(base + path + '?month=2026-12')).text()
  assert.match(profile, /Joining date 2026-10-15/)
  assert.match(profile, /Rent tracking starts 2026-12-07/)
  assert.match(profile, /Refundable deposit ₹4,000/)
  assert.match(profile, /Paid ₹1,000 · Still due ₹4,000/)
  assert.match(profile, /January 2027[\s\S]*₹500[\s\S]*Rent paid in advance/)
  assert.match(await (await fetch(base + path + '?month=2026-10')).text(), /No rent scheduled/)
  assert.equal((await post(path + '/move-out', { date: '2026-12-07', refund: '1000', method: 'cash' })).status, 303)
  assert.equal((await post(path + '/tenancy-details', { joiningDate: '2026-10-15', deposit: '999' })).status, 400)
})
