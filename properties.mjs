import { locationKey } from './rent.mjs'

const propertyTypes = { building: 'Rental building', godown: 'Godown', hostel: 'PG hostel', other: 'Other' }

export function newProperty({ name = '', type, tracking = 'room', address = '', notes = '' }) {
  name = name.trim()
  if (!name || name.length > 100) throw new Error('Enter a property name up to 100 characters.')
  if (!Object.hasOwn(propertyTypes, type)) throw new Error('Choose a property type.')
  if (!['room', 'bed', 'flat'].includes(tracking)) throw new Error('Choose whole rooms, individual beds or flats with areas.')
  return { name, type, tracking: type === 'hostel' ? tracking : 'room', address: address.trim(), notes: notes.trim() }
}

export function newSpace(property, { name = '', floor = '', bedCount }) {
  name = name.trim()
  if (!name || name.length > 100) throw new Error('Enter a space name up to 100 characters.')
  const trackBeds = property.type === 'hostel' && property.tracking === 'bed'
  return {
    name, floor: property.type === 'hostel' ? '' : floor.trim(),
    beds: trackBeds ? makeBeds(bedCount) : [],
    status: 'vacant',
  }
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const escapeHtml = value => value.replace(/[&<>"']/g, character => entities[character])


export function newArea({ name = '', bedCount }) {
  name = name.trim()
  if (!name || name.length > 100 || name.includes(String.fromCharCode(0))) throw new Error('Enter an area name up to 100 characters.')
  return { name, beds: makeBeds(bedCount) }
}

function makeBeds(bedCount) {
  const count = Number(bedCount)
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    throw new Error('Enter a bed count from 1 to 100.')
  }
  return Array.from({ length: count }, (_, index) => 'Bed ' + (index + 1))
}

export const availabilityFilters = { available: 'Vacant', occupied: 'Occupied', reserved: 'Reserved', checkout: 'Checkout due' }

function status(states, spaceId, bedNumber, areaId) {
  return states.get(locationKey(spaceId, bedNumber, areaId))?.status ?? 'Vacant'
}

function spaceAction(assignments, key) {
  const occupant = assignments.get(key)
  if (!occupant) return ''
  const { name, href, action } = occupant
  return ' <a class="space-action" href="' + href + '">' + action + ' · ' + escapeHtml(name) + '</a>'
}

function renderBeds(beds, states, spaceId, areaId, filter) {
  const rows = beds.map((bed, index) => {
    const current = status(states, spaceId, index + 1, areaId)
    return filter && current !== filter ? '' : '<li>' + bed + ' · ' + current +
      spaceAction(states, locationKey(spaceId, index + 1, areaId)) + '</li>'
  }).join('')
  return rows ? '<ul>' + rows + '</ul>' : ''
}

function manageSpaceForm(endpoint, name, kind) {
  return `<details class="flow-action"><summary>Edit or delete ${kind}</summary>
    <form method="post" action="${endpoint}">
      <label>${kind === 'flat' ? 'Flat' : 'Area'} name <input name="name" maxlength="100" required value="${escapeHtml(name)}"></label>
      <button class="primary" name="operation" value="rename">Save name</button>
    </form>
    <form method="post" action="${endpoint}">
      <label class="delete-confirmation"><input type="checkbox" name="confirmed" value="yes" required>
        Confirm removal of this ${kind}${kind === 'flat' ? ' and its areas' : ' and its beds'}.</label>
      <button class="secondary" name="operation" value="delete">Delete ${kind}</button>
    </form></details>`
}


function renderAreas(property, flat, states, filter) {
  const groups = flat.areas.map(area => {
    const beds = renderBeds(area.beds, states, flat.id, area.id, filter)
    if (!beds) return ''
    const count = area.beds.filter((_, index) => status(states, flat.id, index + 1, area.id) === 'Vacant').length
    return `<section class="flat-area">
    <h3>${escapeHtml(area.name)} <small>${count} / ${area.beds.length} vacant</small></h3>
    ${beds}${filter ? '' : manageSpaceForm('/properties/' + property.id + '/spaces/' + flat.id + '/areas/' + area.id + '/manage', area.name, 'area')}</section>`
  }).join('')
  if (filter) return groups
  return `${groups || '<p>No areas yet.</p>'}
    <details id="add-area-${flat.id}" class="flow-action"><summary>Add an area</summary><form method="post" action="/properties/${property.id}/spaces/${flat.id}/areas">
    <div class="suggestions" aria-label="Common area names">
      ${['Hall', 'Bedroom 1', 'Bedroom 2', 'Kitchen'].map(name =>
        '<button type="button" aria-pressed="false" data-area-name="' + name + '">' + name + '</button>').join('')}
    </div>
    <label>Area name <input name="name" placeholder="Hall, Bedroom 1 or Kitchen" required maxlength="100"></label>
    <label>Number of beds <input type="number" name="bedCount" min="1" max="100" value="1" required></label>
    <button class="primary">Save area</button></form></details>`
}

function renderSpace(property, space, states, filter) {
  let detail
  if (property.tracking === 'flat') {
    detail = renderAreas(property, space, states, filter)
    if (!filter) detail += manageSpaceForm('/properties/' + property.id + '/spaces/' + space.id + '/manage', space.name, 'flat')
  }
  else if (space.beds.length) detail = renderBeds(space.beds, states, space.id, undefined, filter)
  else {
    const current = status(states, space.id)
    detail = filter && current !== filter ? '' : ' · ' + current + spaceAction(states, locationKey(space.id))
  }
  if (!detail) return ''
  return '<li id="space-' + space.id + '"><strong>' + escapeHtml(space.name) + '</strong>' +
    (space.floor ? ' · ' + escapeHtml(space.floor) : '') + detail + '</li>'
}

export function renderProperties(properties, message = '', states = new Map(), date = '', filterKey = '', today = date, propertyId = 0) {
  const filter = availabilityFilters[filterKey]
  const filters = [['', 'All'], ['available', 'Available'], ['occupied', 'Occupied'], ['reserved', 'Reserved'], ['checkout', 'Checkout due']]
  const shortcuts = filters.map(([key, label]) => {
    const params = new URLSearchParams()
    if (date !== today) params.set('date', date)
    if (propertyId) params.set('property', propertyId)
    if (key) params.set('status', key)
    const path = '/properties' + (params.size ? '?' + params : '')
    return '<a' + (key === filterKey ? ' aria-current="true"' : '') + ' href="' + path.replaceAll('&', '&amp;') + '">' + label + '</a>'
  }).join('')
  const selector = properties.map(property => '<option value="' + property.id + '"' +
    (property.id === propertyId ? ' selected' : '') + '>' + escapeHtml(property.name) + '</option>').join('')
  const unpaid = propertyId ? '<a class="secondary" href="/people?property=' + propertyId +
    '&amp;rent=unpaid&amp;month=' + date.slice(0, 7) + '">Unpaid rent</a>' : ''
  const availability = date ? `<section class="screen-toolbar" aria-label="Availability">
    <div class="screen-tools"><a class="primary" href="#add-property">Add property</a>
    <details class="date-picker"><summary>${date === today ? 'Today' : date}</summary>
    <form method="get" action="/properties"><label>Availability date <input type="date" name="date" value="${date}" required></label>
    ${filterKey ? '<input type="hidden" name="status" value="' + filterKey + '">' : ''}${propertyId ? '<input type="hidden" name="property" value="' + propertyId + '">' : ''}
    <button class="primary">Show availability</button></form></details></div>
    <form class="property-filter" method="get" action="/properties">
      <input type="hidden" name="date" value="${date}">
      ${filterKey ? '<input type="hidden" name="status" value="' + filterKey + '">' : ''}
      <label>Property or hostel <select name="property"><option value="">All properties</option>${selector}</select></label>
      <button class="primary">Apply property</button>
    </form>
    <div class="filter-links" aria-label="Filter spaces by status">${shortcuts}${unpaid}</div></section>` : ''
  const cards = properties.filter(property => !propertyId || property.id === propertyId).map(property => {
    const hostel = property.type === 'hostel'
    const flat = property.tracking === 'flat'
    const noun = flat ? 'flat' : hostel ? 'room' : 'unit'
    const title = noun[0].toUpperCase() + noun.slice(1)
    const spaces = property.spaces.map(space => renderSpace(property, space, states, filter)).join('')
    if (filter && !spaces) return ''
    return `<section class="empty property-card" id="property-${property.id}"><h2>${escapeHtml(property.name)}</h2>
    <p>${propertyTypes[property.type]}${property.address ? ' · ' + escapeHtml(property.address) : ''}</p>
    ${property.notes ? '<p>' + escapeHtml(property.notes) + '</p>' : ''}
    ${spaces ? '<ul class="spaces">' + spaces + '</ul>' : '<p>No spaces yet.</p>'}
    <details id="add-space-${property.id}" class="flow-action"><summary>Add a ${noun}</summary>
    <form method="post" action="/properties/${property.id}/spaces">
    <label>${title} name <input name="name" required maxlength="100"></label>
    ${hostel ? (property.tracking === 'bed' ? '<label>Number of beds <input type="number" name="bedCount" min="1" max="100" value="1" required></label>' : '') : '<label>Floor (optional) <input name="floor" maxlength="100"></label>'}
    <button class="primary">Save ${noun}</button></form></details></section>`
  }).join('')
  const options = Object.entries(propertyTypes).map(([type, label]) => '<option value="' + type + '">' + label + '</option>').join('')
  return `${message ? '<p role="alert">' + escapeHtml(message) + '</p>' : ''}
  ${availability}${cards || (filter ? '<p>No spaces match this status.</p>' : '')}
  <details class="empty add-card" id="add-property"${properties.length && !message ? '' : ' open'}>
  <summary>Add property</summary>
  <form method="post" action="/properties" data-property-form>
    <label>Property name <input name="name" required maxlength="100"></label>
    <label>Property type <select name="type">${options}</select></label>
    <label data-hostel-tracking>Hostel tracking <select name="tracking"><option value="room">Whole room</option><option value="bed">Individual beds</option><option value="flat">Flats with named areas</option></select><small>Use this for 1BHK or 2BHK flats with beds in more than one area.</small></label>
    <details><summary>Address and notes (optional)</summary><label>Address (optional) <input name="address" maxlength="300"></label>
    <label>Notes (optional) <textarea name="notes" maxlength="1000"></textarea></label>
    </details><button class="primary">Save property</button>
  </form></details>`
}
