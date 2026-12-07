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

function status(occupied, spaceId, bedNumber, areaId) {
  return occupied.has(locationKey(spaceId, bedNumber, areaId)) ? 'Occupied' : 'Vacant'
}

function renderBeds(beds, occupied, spaceId, areaId) {
  return '<ul>' + beds.map((bed, index) =>
    '<li>' + bed + ' · ' + status(occupied, spaceId, index + 1, areaId) + '</li>'
  ).join('') + '</ul>'
}
function renderAreas(property, flat, occupied) {
  const groups = flat.areas.map(area => {
    const count = area.beds.filter((_, index) => !occupied.has(locationKey(flat.id, index + 1, area.id))).length
    return `<section class="flat-area">
    <h3>${escapeHtml(area.name)} <small>${count} / ${area.beds.length} vacant</small></h3>
    ${renderBeds(area.beds, occupied, flat.id, area.id)}</section>`
  }).join('')
  return `${groups || '<p>No areas yet.</p>'}
    <details><summary>Add an area</summary><form method="post" action="/properties/${property.id}/spaces/${flat.id}/areas">
    <label>Area name <input name="name" placeholder="Hall, Bedroom 1 or Kitchen" required maxlength="100"></label>
    <label>Number of beds <input type="number" name="bedCount" min="1" max="100" required></label>
    <button class="primary">Save area</button></form></details>`
}

export function renderProperties(properties, message = '', occupied = new Set()) {
  const cards = properties.map(property => {
    const hostel = property.type === 'hostel'
    const flat = property.tracking === 'flat'
    const noun = flat ? 'flat' : hostel ? 'room' : 'unit'
    const title = noun[0].toUpperCase() + noun.slice(1)
    const spaces = property.spaces.map(space =>
      '<li><strong>' + escapeHtml(space.name) + '</strong>' +
      (space.floor ? ' · ' + escapeHtml(space.floor) : '') +
      (flat ? renderAreas(property, space, occupied) : space.beds.length ? renderBeds(space.beds, occupied, space.id) : ' · ' + status(occupied, space.id)) +
      '</li>'
    ).join('')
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
  <section class="empty" id="add-property"><h2>Add property</h2>
  <form method="post" action="/properties">
    <label>Property name <input name="name" required maxlength="100"></label>
    <label>Property type <select name="type">${options}</select></label>
    <label>Hostel tracking <select name="tracking"><option value="room">Whole room</option><option value="bed">Individual beds</option><option value="flat">Flats with named areas</option></select></label>
    <label>Address (optional) <input name="address" maxlength="300"></label>
    <label>Notes (optional) <textarea name="notes" maxlength="1000"></textarea></label>
    <button class="primary">Save property</button>
  </form></section>${cards}`
}
