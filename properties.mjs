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
  if (!name || name.length > 100) throw new Error('Enter an area name up to 100 characters.')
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
  return states.get(locationKey(spaceId, bedNumber, areaId)) ?? 'Vacant'
}

function renderBeds(beds, states, spaceId, areaId, filter) {
  const rows = beds.map((bed, index) => {
    const current = status(states, spaceId, index + 1, areaId)
    return filter && current !== filter ? '' : '<li>' + bed + ' · ' + current + '</li>'
  }).join('')
  return rows ? '<ul>' + rows + '</ul>' : ''
}

function renderAreas(property, flat, states, filter) {
  const groups = flat.areas.map(area => {
    const beds = renderBeds(area.beds, states, flat.id, area.id, filter)
    if (!beds) return ''
    const count = area.beds.filter((_, index) => status(states, flat.id, index + 1, area.id) === 'Vacant').length
    return `<section class="flat-area">
    <h3>${escapeHtml(area.name)} <small>${count} / ${area.beds.length} vacant</small></h3>
    ${beds}</section>`
  }).join('')
  if (filter) return groups
  return `${groups || '<p>No areas yet.</p>'}
    <details><summary>Add an area</summary><form method="post" action="/properties/${property.id}/spaces/${flat.id}/areas">
    <label>Area name <input name="name" placeholder="Hall, Bedroom 1 or Kitchen" required maxlength="100"></label>
    <label>Number of beds <input type="number" name="bedCount" min="1" max="100" required></label>
    <button class="primary">Save area</button></form></details>`
}

function renderSpace(property, space, states, filter) {
  let detail
  if (property.tracking === 'flat') detail = renderAreas(property, space, states, filter)
  else if (space.beds.length) detail = renderBeds(space.beds, states, space.id, undefined, filter)
  else {
    const current = status(states, space.id)
    detail = filter && current !== filter ? '' : ' · ' + current
  }
  if (!detail) return ''
  return '<li><strong>' + escapeHtml(space.name) + '</strong>' +
    (space.floor ? ' · ' + escapeHtml(space.floor) : '') + detail + '</li>'
}

export function renderProperties(properties, message = '', states = new Map(), date = '', filterKey = '') {
  const filter = availabilityFilters[filterKey]
  const filters = Object.entries(availabilityFilters).map(([key, label]) =>
    '<option value="' + key + '"' + (key === filterKey ? ' selected' : '') + '>' + (key === 'available' ? 'Available' : label) + '</option>'
  ).join('')
  const availability = date ? `<section class="empty"><h2>Availability</h2>
    <form method="get" action="/properties"><label>Availability date <input type="date" name="date" value="${date}" required></label>
    <label>Status <select name="status"><option value="">All statuses</option>${filters}</select></label>
    <button class="primary">Show availability</button></form></section>` : ''
  const cards = properties.map(property => {
    const hostel = property.type === 'hostel'
    const flat = property.tracking === 'flat'
    const noun = flat ? 'flat' : hostel ? 'room' : 'unit'
    const title = noun[0].toUpperCase() + noun.slice(1)
    const spaces = property.spaces.map(space => renderSpace(property, space, states, filter)).join('')
    if (filter && !spaces) return ''
    return `<section class="empty"><h2>${escapeHtml(property.name)}</h2>
    <p>${propertyTypes[property.type]}${property.address ? ' · ' + escapeHtml(property.address) : ''}</p>
    ${property.notes ? '<p>' + escapeHtml(property.notes) + '</p>' : ''}
    ${spaces ? '<ul class="spaces">' + spaces + '</ul>' : '<p>No spaces yet.</p>'}
    <details><summary>Add a ${noun}</summary>
    <form method="post" action="/properties/${property.id}/spaces">
    <label>${title} name <input name="name" required maxlength="100"></label>
    ${hostel ? (property.tracking === 'bed' ? '<label>Number of beds <input type="number" name="bedCount" min="1" max="100" required></label>' : '') : '<label>Floor (optional) <input name="floor" maxlength="100"></label>'}
    <button class="primary">Save ${noun}</button></form></details></section>`
  }).join('')
  const options = Object.entries(propertyTypes).map(([type, label]) => '<option value="' + type + '">' + label + '</option>').join('')
  return `${message ? '<p role="alert">' + escapeHtml(message) + '</p>' : ''}
  ${availability}<section class="empty" id="add-property"><h2>Add property</h2>
  <form method="post" action="/properties">
    <label>Property name <input name="name" required maxlength="100"></label>
    <label>Property type <select name="type">${options}</select></label>
    <label>Hostel tracking <select name="tracking"><option value="room">Whole room</option><option value="bed">Individual beds</option><option value="flat">Flats with named areas</option></select></label>
    <label>Address (optional) <input name="address" maxlength="300"></label>
    <label>Notes (optional) <textarea name="notes" maxlength="1000"></textarea></label>
    <button class="primary">Save property</button>
  </form></section>${cards || (filter ? '<p>No spaces match this status.</p>' : '')}`
}
