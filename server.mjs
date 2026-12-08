import { createServer } from 'node:http'
import { isIP } from 'node:net'
import { AccountError, createAccounts } from './accounts.mjs'
import { renderAccountControls, renderAccountForm } from './account-views.mjs'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createStore } from './store.mjs'
import { authorizedOwner, deploymentConfig } from './deployment.mjs'

export { deploymentConfig }
import { availableLocations, dayInIndia, methods, parsePaise, paymentInput, tenantContact, tenantInput, validDate, validMonth } from './rent.mjs'
import { renderPeople, renderTenant } from './people.mjs'
import { depositInput } from './deposits.mjs'
import { buildMoney, correctionReason, expenseInput, expenseTargets } from './money.mjs'
import { renderMoney } from './money-views.mjs'
import { homeAttention, monthlyDue, monthSnapshot, monthlyReport, reportInputs } from './reports.mjs'
import { exportReport, renderHome, renderReport } from './report-views.mjs'
import { stayInput, stayStatus } from './stays.mjs'
import { renderStay, renderStays } from './stay-views.mjs'
import { availabilityFilters, newArea, newProperty, newSpace, renderProperties } from './properties.mjs'

const css = readFileSync(new URL('./app.css', import.meta.url))
const browserScripts = new Map(['stay-preview.mjs', 'stays.mjs', 'rent.mjs', 'money-form.mjs', 'ux.mjs'].map(name =>
  ['/' + name, readFileSync(new URL('./' + name, import.meta.url))]
))
const sections = [
  ['/', 'Home', 'Portfolio overview'],
  ['/properties', 'Properties', 'Buildings, godowns and paying guest hostels will appear here.'],
  ['/people', 'People', 'Tenant and guest records will appear here.'],
  ['/money', 'Money', 'Payments received and expenses paid will appear here.'],
  ['/reports', 'Reports', 'Monthly summaries will appear here.'],
]

function render(page, content) {
  const [path, label, description] = page
  const nav = sections.map(([href, name]) =>
    '<a aria-label="' + name + '" href="' + href + '"' + (href === path ? ' aria-current="page"' : '') + '>' + name + '</a>'
  ).join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${label} · Property &amp; Hostel Manager</title><link rel="stylesheet" href="/app.css"><script type="module" src="/ux.mjs"></script></head>
  <body><a class="skip" href="#main">Skip to content</a>
  <header><div class="topbar"><a href="/" class="brand">Property &amp; Hostel Manager</a>
  <details class="quick-add"><summary>+ Add</summary><div>
    <a href="/properties#add-property">Property or space</a><a href="/people#add-person">Add tenant</a>
    <a href="/people/stays#book-stay">Book a stay</a><a href="/money?tab=spent">Expense</a>
  </div></details></div></header>
  <main id="main"><h1>${path === '/' ? description : label}</h1>
    ${content ?? '<section class="empty"><p>' + description + '</p></section>'}
  </main><nav aria-label="Main navigation">${nav}</nav></body></html>`
}

function respond(response, status, type, body) {
  response.writeHead(status, {
    'Content-Type': type + '; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  }).end(body)
}

function peopleResponse(store, path, query, today, fields) {
  const currentMonth = today.slice(0, 7)
  const rawMonth = query.get('month') ?? ''
  let month = validMonth(rawMonth) ? rawMonth : currentMonth
  const route = /^\/people\/(\d+)(?:\/(payments|rent|move-out|deposit|contact|tenancy-details|advance))?$/.exec(path)
  const properties = store.list()
  const selected = Number(query.get('property')) || 0
  const propertyId = properties.some(property => property.id === selected) ? selected : 0
  const locations = availableLocations(properties)
  const index = (message, status = 200) => {
    const scoped = availableLocations(properties.filter(property => !propertyId || property.id === propertyId))
    const unpaid = query.get('rent') === 'unpaid'
    const keys = new Set(scoped.map(location => location.key))
    const scopedTenants = store.rent.list().filter(tenant => !propertyId || keys.has(tenant.location))
    const tenants = scopedTenants
      .map(tenant => unpaid ? { ...tenant, due: monthlyDue(store.rent.profile(tenant.id), month)?.balance ?? 0 } : tenant)
      .filter(tenant => !unpaid || tenant.due > 0)
    return { status, html: renderPeople(tenants, scoped, today, message, { properties, propertyId, unpaid, month, scopedTenants }) }
  }
  if (path === '/people') {
    if (!fields) return index()
    try {
      const location = locations.find(item => item.key === fields.location)
      if (!location) throw new Error('Choose an existing unit, room or bed.')
      if (Object.hasOwn(fields, 'propertyId') && Number(fields.propertyId) !== location.propertyId) {
        throw new Error('Choose a unit, room or bed in the selected property or hostel.')
      }
      const tenantId = store.rent.add(fields.location, tenantInput(fields, today))
      if (!tenantId) return index('This space already has a monthly tenant or a conflicting hostel reservation.', 409)
      return { redirect: '/people/' + tenantId }
    } catch (error) {
      return index(error.message, 400)
    }
  }
  const id = Number(route[1])
  const tenant = store.rent.profile(id)
  if (!tenant || Boolean(route[2]) !== Boolean(fields)) return { status: 404 }
  const label = locations.find(location => location.key === tenant.location)?.label
  if (fields && validMonth(fields.month)) month = fields.month
  const profile = (message, status = 200) => ({ status, html: renderTenant(tenant, label, month, today, message) })
  if (!fields) return profile()
  try {
    if (route[2] === 'tenancy-details') {
      const joiningDate = fields.joiningDate ?? ''
      if (joiningDate && !validDate(joiningDate)) throw new Error('Enter a valid joining date.')
      store.rent.updateTenancy(id, { joiningDate, deposit: parsePaise(fields.deposit || '0'), depositUnknown: !fields.deposit })
      return { redirect: '/people/' + id + '?month=' + month + '#tenancy-details' }
    }
    if (route[2] === 'advance') {
      const payment = paymentInput({ date: fields.date, method: fields.method, month: fields.month, amount: fields.amount }, today)
      if (payment.allocations[0].month <= payment.date.slice(0, 7)) {
        throw new Error('Choose a rent month after the date the advance was received.')
      }
      store.rent.pay(id, payment)
      return { redirect: '/people/' + id + '?month=' + month + '#payment-history' }
    }
    if (route[2] === 'contact') {
      store.rent.updateContact(id, tenantContact(fields))
      return { redirect: '/people/' + id + '?month=' + month + '#tenant-details' }
    }
    if (route[2] === 'move-out' || route[2] === 'deposit') {
      const entry = depositInput(fields, today, tenant.movedOut ?? tenant.moveIn)
      if (route[2] === 'move-out') store.rent.close(id, entry)
      else store.rent.settleDeposit(id, entry)
    } else if (route[2] === 'payments') store.rent.pay(id, paymentInput(fields, today))
    else {
      const rent = parsePaise(fields.rent)
      if (!validMonth(fields.month) || !rent) throw new Error('Enter a future month and a positive rent amount.')
      store.rent.revise(id, fields.month, rent, currentMonth)
    }
    return { redirect: '/people/' + id + '?month=' + month }
  } catch (error) {
    return profile(error.message, 400)
  }
}

function stayResponse(store, path, today, fields) {
  const locations = availableLocations(store.list().filter(property => property.type === 'hostel'))
  const index = (message, status = 200, alternatives = []) =>
    ({ status, html: renderStays(store.stays.list(), locations, fields, message, alternatives) })
  if (path === '/people/stays') {
    if (!fields) return index()
    try {
      const stay = stayInput(fields)
      if (!locations.some(location => location.key === stay.location)) throw new Error('Choose an existing hostel room or bed.')
      if (stay.checkOut.slice(0, 10) < today) throw new Error('Checkout must be today or later.')
      const id = store.stays.add({ ...stay, recordedOn: today })
      if (id) return { redirect: '/people/stays/' + id }
      const alternatives = locations.filter(location => !store.stays.blocked(location.key, stay.checkIn, stay.checkOut))
      const message = 'This space is occupied or reserved for those dates.' + (alternatives.length ? '' : ' No other spaces are available.')
      return index(message, 409, alternatives)
    } catch (error) {
      return index(error.message, 400)
    }
  }
  const [, rawId, action] = /^\/people\/stays\/(\d+)(?:\/(check-in|check-out|extend|deposit))?$/.exec(path)
  const id = Number(rawId)
  const stay = store.stays.profile(id)
  if (!stay || Boolean(action) !== Boolean(fields)) return { status: 404 }
  const location = locations.find(item => item.key === stay.location)?.label ?? 'Space unavailable'
  const profile = (message, status = 200) => ({ status, html: renderStay(stay, location, today, message) })
  if (!fields) return profile()
  try {
    if (action === 'check-in') store.stays.checkIn(id, today)
    if (action === 'deposit') store.stays.settleDeposit(id, depositInput(fields, today, stay.departed))
    if (action === 'check-out') store.stays.checkOut(id, today, {
      paymentMethod: Object.hasOwn(methods, fields.paymentMethod) ? fields.paymentMethod : undefined,
      received: parsePaise(fields.received || '0'), extra: parsePaise(fields.extra || '0'),
      ...depositInput({ ...fields, date: today }, today, stay.arrived),
    })
    if (action === 'extend' && !store.stays.extend(id, fields.checkOut ?? '', today)) {
      return profile('This room or bed has another booking during the extension.', 409)
    }
    return { redirect: '/people/stays/' + id }
  } catch (error) {
    return profile(error.message, 400)
  }
}

function spaceAssignments(store, date, today) {
  const assignments = new Map()
  const priority = { Reserved: 1, 'Checkout due': 2, Occupied: 3 }
  for (const stay of store.stays.list()) {
    const status = stayStatus(stay, date, today)
    if (status && priority[status] > (priority[assignments.get(stay.location)?.status] ?? 0)) {
      const canCheckout = stay.state === 'occupied'
      assignments.set(stay.location, { status, name: stay.name, action: canCheckout ? 'Check out' : 'Open stay',
        href: '/people/stays/' + stay.id + (canCheckout ? '#checkout' : '') })
    }
  }
  for (const tenant of store.rent.list()) {
    if (tenant.moveIn <= date && (!tenant.movedOut || tenant.movedOut > date)) {
      assignments.set(tenant.location, { status: 'Occupied', name: tenant.name, action: tenant.movedOut ? 'Open tenancy' : 'Move out',
        href: '/people/' + tenant.id + (tenant.movedOut ? '' : '#move-out') })
    }
  }
  return assignments
}

function spaceStates(store, date, today) {
  return new Map([...spaceAssignments(store, date, today)].map(([key, record]) => [key, record.status]))
}

function moneyResponse(store, path, query, today, fields) {
  const properties = store.list()
  const tab = query.get('tab') === 'received' ? 'received' : 'spent'
  const index = (message, status = 200) => {

    const { model } = reportContext(store, properties, today)
    return { status, html: renderMoney(properties, model, tab, today, message) }
  }
  if (!fields) return path === '/money' ? index() : { status: 404 }
  try {
    const rent = /^\/money\/rent\/(\d+)\/correct$/.exec(path)
    if (rent) {
      store.rent.voidPayment(Number(rent[1]), today, correctionReason(fields.reason))
      return { redirect: '/money?tab=received' }
    }
    const expense = expenseInput(fields, properties, expenseTargets(properties), today)
    if (path === '/money/expenses') store.expenses.add(expense)
    else {
      const [, id] = /^\/money\/expenses\/(\d+)\/correct$/.exec(path)
      store.expenses.correct(Number(id), expense, correctionReason(fields.reason), today)
    }
    return { redirect: '/money?tab=spent' }
  } catch (error) {
    return index(error.message, 400)
  }
}

function reportContext(store, properties, today) {
  const states = new Map()
  const stateAtDate = date => {
    if (!states.has(date)) states.set(date, spaceStates(store, date, today))
    return states.get(date)
  }
  return { stateAtDate, model: buildMoney(store, properties, stateAtDate), records: reportInputs(store, properties) }
}

function sendReport(response, store, path, query, today, head) {
  const properties = store.list()
  const requested = query.get('month') ?? ''
  const month = validMonth(requested) ? requested : today.slice(0, 7)
  const selected = Number(query.get('property'))
  const property = properties.find(item => item.id === selected)
  if (selected && !property) {
    respond(response, 404, 'text/plain', head ? undefined : 'Property not found')
    return
  }
  const date = monthSnapshot(month, today)
  const { stateAtDate, model, records } = reportContext(store, properties, today)
  const report = monthlyReport(model, records, month, property?.id, date, stateAtDate(date))
  if (path === '/reports.csv') {
    response.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="property-report-' + month + '.csv"',
      'X-Content-Type-Options': 'nosniff',
    }).end(head ? undefined : exportReport(report, month, property?.name ?? 'All properties', date))
    return
  }
  sendSection(response, { status: 200, html: renderReport(report, properties, month, property?.id, date) }, head, sections[4])
}

function sendSection(response, result, head = false, section = sections[2]) {
  if (result.redirect) {
    response.writeHead(303, { Location: result.redirect }).end()
    return
  }
  if (!result.html) {
    respond(response, result.status, 'text/plain', head ? undefined : 'Tenant not found')
    return
  }
  respond(response, result.status, 'text/html', head ? undefined : render(section, result.html))
}

function acceptsFormOrigin(request, required = false) {
  const { origin, host } = request.headers
  return origin ? origin === 'http://' + host || origin === 'https://' + host : !required
}

async function readForm(request) {
  if (!request.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) {
    throw new AccountError('Expected a form submission.', 415)
  }
  let size = 0
  const chunks = []
  for await (const chunk of request) {
    size += chunk.length
    if (size <= 16384) chunks.push(chunk)
  }
  if (size > 16384) throw new AccountError('Form is too large.', 413)
  return Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()))
}

async function serveAccountRoute(accounts, request, response, path, query, secureCookies) {
  const method = request.method
  const signup = path === '/sign-up'
  if (path !== '/sign-out' && (method === 'GET' || method === 'HEAD')) {
    respond(response, 200, 'text/html', method === 'HEAD' ? undefined :
      renderAccountForm({ signup, signedOut: query.get('signed-out') === '1' }))
    return
  }
  if (method !== 'POST') {
    response.writeHead(405, { Allow: path === '/sign-out' ? 'POST' : 'GET, HEAD, POST' }).end()
    return
  }
  if (!acceptsFormOrigin(request, true)) {
    respond(response, 403, 'text/plain', 'Form origin does not match this app')
    return
  }
  let fields
  try {
    fields = await readForm(request)
    if (path === '/sign-out') {
      accounts.signout(request.headers.cookie)
      response.writeHead(303, { Location: '/sign-in?signed-out=1', 'Set-Cookie': accounts.cookie() }).end()
      return
    }
    const forwarded = secureCookies ? request.headers['x-forwarded-for']?.split(',').at(-1)?.trim() : undefined
    const address = isIP(forwarded ?? '') ? forwarded : request.socket.remoteAddress ?? 'unknown'
    const token = signup ? await accounts.signup(fields, address, request.headers.cookie) :
      await accounts.login(fields, address, request.headers.cookie)
    response.writeHead(303, { Location: '/', 'Set-Cookie': accounts.cookie(token) }).end()
  } catch (error) {
    if (!(error instanceof AccountError)) console.error(error)
    const status = error instanceof AccountError ? error.status : 500
    respond(response, status, 'text/html', renderAccountForm({ signup, username: fields?.username?.slice(0, 80),
      message: status === 500 ? 'Could not complete the request. Please try again.' : error.message }))
  }
}

export function createApp({ filename = ':memory:', today = dayInIndia, auth, accountsDir, secureCookies = false } = {}) {
  const ownerStore = createStore(filename)
  if (accountsDir && !auth) throw new Error('Owner authentication is required when adding self-service accounts.')
  const accounts = accountsDir ? createAccounts({ directory: accountsDir, auth, secure: secureCookies }) : null
  const canRead = authorizedOwner(auth)
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    // Preserve the origin of same-origin form posts without sending referrers to other sites.
    response.setHeader('Referrer-Policy', 'same-origin')
    response.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
    const method = request.method
    const [path, queryString] = request.url.split('?')
    if (path === '/healthz' && (method === 'GET' || method === 'HEAD')) {
      respond(response, 200, 'text/plain', method === 'HEAD' ? undefined : 'ok')
      return
    }
    const query = new URLSearchParams(queryString)
    const reading = method === 'GET' || method === 'HEAD'
    if (accounts && (path === '/sign-in' || path === '/sign-up' || path === '/sign-out')) {
      await serveAccountRoute(accounts, request, response, path, query, secureCookies)
      return
    }
    if (accounts && reading && path === '/app.css') {
      respond(response, 200, 'text/css', method === 'HEAD' ? undefined : css)
      return
    }
    const session = accounts?.session(request.headers.cookie)
    if (!session && !canRead(request.headers.authorization)) {
      if (accounts) {
        if (reading && path === '/') {
          respond(response, 200, 'text/html', method === 'HEAD' ? undefined : renderAccountForm({ signup: false }))
        } else if (reading && !path.endsWith('.csv')) {
          response.writeHead(303, { Location: '/sign-in' }).end()
        } else {
          respond(response, 401, 'text/plain', 'Sign in to open your account')
        }
      } else {
        response.setHeader('WWW-Authenticate', 'Basic realm="Property and Hostel Manager", charset="UTF-8"')
        respond(response, 401, 'text/plain', method === 'HEAD' ? undefined : 'Owner sign-in required')
      }
      return
    }
    const store = session ? accounts.storeFor(session, ownerStore) : ownerStore
    if (store !== ownerStore) response.once('close', store.close)
    const peoplePath = /^\/people(?:\/\d+(?:\/(?:payments|rent|move-out|deposit|contact|tenancy-details|advance))?)?$/.test(path)
    const stayPath = /^\/people\/stays(?:\/\d+(?:\/(?:check-in|check-out|extend|deposit))?)?$/.test(path)
    const remindersPath = path === '/home/reminders'
    const moneyPath = /^\/money\/(?:expenses(?:\/\d+\/correct)?|rent\/\d+\/correct)$/.test(path)
    const page = sections.find(([href]) => href === path)
    const spacePath = /^\/properties\/(\d+)\/spaces$/.exec(path)
    const areaPath = /^\/properties\/(\d+)\/spaces\/(\d+)\/areas$/.exec(path)
    const managePath = /^\/properties\/(\d+)\/spaces\/(\d+)(?:\/areas\/(\d+))?\/manage$/.exec(path)
    const propertyPath = spacePath || areaPath || managePath
    if (method === 'POST' && (path === '/properties' || propertyPath || peoplePath || stayPath || moneyPath || remindersPath)) {
      if (!acceptsFormOrigin(request)) {
        respond(response, 403, 'text/plain', 'Form origin does not match this app')
        return
      }
      const property = propertyPath && store.find(Number(propertyPath[1]))
      if (propertyPath && !property) {
        respond(response, 404, 'text/plain', 'Property not found')
        return
      }
      const flatId = areaPath && Number(areaPath[2])
      if (areaPath && (property.tracking !== 'flat' || !store.hasSpace(property.id, flatId))) {
        respond(response, 404, 'text/plain', 'Flat not found')
        return
      }
      try {
        const fields = await readForm(request)
        if (peoplePath) {
          sendSection(response, peopleResponse(store, path, query, today(), fields))
          return
        }
        if (stayPath) {
          sendSection(response, stayResponse(store, path, today(), fields))
          return
        }
        if (moneyPath) {
          sendSection(response, moneyResponse(store, path, query, today(), fields), false, sections[3])
          return
        }
        if (remindersPath) {
          if (!['on', 'off'].includes(fields.enabled)) {
            respond(response, 400, 'text/plain', 'Choose whether reminders are on or off')
            return
          }
          store.settings.setReminders(fields.enabled === 'on')
          response.writeHead(303, { Location: '/' }).end()
          return
        }
        if (managePath) {
          const space = Number(managePath[2])
          const area = Number(managePath[3]) || 0
          const name = (fields.name ?? '').trim()
          const { operation } = fields
          let result
          if (property.tracking !== 'flat') result = { status: 404, message: 'Flat or area not found.' }
          else if (operation === 'rename' && (!name || name.length > 100 || name.includes(String.fromCharCode(0)))) {
            result = { status: 400, message: 'Enter a name up to 100 characters.' }
          } else if (operation !== 'rename' && (operation !== 'delete' || fields.confirmed !== 'yes')) {
            result = { status: 400, message: 'Confirm deletion before removing this space.' }
          } else result = store.manageSpace(property.id, space, area, operation, name)
          if (result.status === 303) {
            const anchor = operation === 'delete' && !area ? '#property-' + property.id : '#space-' + space
            response.writeHead(303, { Location: '/properties' + anchor }).end()
          } else {
            const date = today()
            const listing = renderProperties(store.list(), result.message, spaceAssignments(store, date, date), date, '', date, property.id)
            respond(response, result.status, 'text/html', render(sections[1], listing))
          }
          return
        }
        let record
        try {
          record = areaPath ? newArea(fields) : property ? newSpace(property, fields) : newProperty(fields)
        } catch (error) {
          respond(response, 400, 'text/html', render(sections[1], renderProperties(store.list(), error.message)))
          return
        }
        let nextStep
        if (areaPath) {
          if (!store.addArea(flatId, record)) {
            respond(response, 400, 'text/html', render(sections[1], renderProperties(store.list(), 'An area with that name already exists in this flat.')))
            return
          }
          nextStep = '#space-' + flatId
        } else if (property) {
          const { lastInsertRowid } = store.addSpace(property.id, record)
          nextStep = (property.tracking === 'flat' ? '#add-area-' : '#space-') + lastInsertRowid
        } else {
          const { lastInsertRowid } = store.addProperty(record)
          nextStep = '#add-space-' + lastInsertRowid
        }

        response.writeHead(303, { Location: '/properties' + nextStep }).end()
      } catch (error) {
        if (!(error instanceof AccountError)) console.error(error)
        respond(response, error instanceof AccountError ? error.status : 500, 'text/plain',
          error instanceof AccountError ? error.message : 'Could not save the record')
      }
      return
    }
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { Allow: path === '/properties' || propertyPath ? 'GET, HEAD, POST' : 'GET, HEAD' }).end()
      return
    }
    if (peoplePath) {
      sendSection(response, peopleResponse(store, path, query, today()), method === 'HEAD')
      return
    }
    if (stayPath) {
      sendSection(response, stayResponse(store, path, today()), method === 'HEAD')
      return
    }
    if (path === '/money' || moneyPath) {
      sendSection(response, moneyResponse(store, path, query, today()), method === 'HEAD', sections[3])
      return
    }
    if (path === '/reports' || path === '/reports.csv') {
      sendReport(response, store, path, query, today(), method === 'HEAD')
      return
    }
    if (path === '/') {
      if (method === 'HEAD') {
        respond(response, 200, 'text/html')
        return
      }
      const date = today()
      const properties = store.list()
      const { stateAtDate, model, records } = reportContext(store, properties, date)
      const report = monthlyReport(model, records, date.slice(0, 7), undefined, date, stateAtDate(date))
      const reminders = store.settings.reminders()
      const attention = reminders ? homeAttention(records, date) : []
      respond(response, 200, 'text/html', render(page, renderHome(report, model, records, attention, reminders, date, properties.length > 0) + renderAccountControls(session)))
      return
    }
    const script = browserScripts.get(path)
    if (script) {
      respond(response, 200, 'text/javascript', method === 'HEAD' ? undefined : script)
      return
    }
    const stylesheet = path === '/app.css'
    const status = page || stylesheet ? 200 : 404
    const type = stylesheet ? 'text/css' : page ? 'text/html' : 'text/plain'
    const properties = path === '/properties' && method === 'GET' ? store.list() : []
    const currentDate = today()
    const requested = query.get('date') ?? ''
    const date = path === '/properties' && validDate(requested) ? requested : currentDate
    const filter = query.get('status') ?? ''
    const states = properties.length ? spaceAssignments(store, date, currentDate) : new Map()


    const pageContent = path === '/properties' ? renderProperties(properties, '', states, date,
      Object.hasOwn(availabilityFilters, filter) ? filter : '', currentDate,
      properties.find(property => property.id === Number(query.get('property')))?.id ?? 0) : undefined
    const content = stylesheet ? css : page ? render(page, pageContent) : 'Page not found'
    respond(response, status, type, method === 'HEAD' ? undefined : content)
  })
  server.once('close', () => {
    accounts?.close()
    ownerStore.close()
  })
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = deploymentConfig(process.env)
  const server = createApp(config)
  server.listen(config.port, config.host, () => console.log('Listening on port ' + config.port))
  process.once('SIGTERM', () => server.close())
}
