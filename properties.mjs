const propertyTypes = { building: 'Rental building', godown: 'Godown', hostel: 'PG hostel', other: 'Other' }

export function newProperty({ name = '', type, tracking = 'room', address = '', notes = '' }) {
  name = name.trim()
  if (!name || name.length > 100) throw new Error('Enter a property name up to 100 characters.')
  if (!Object.hasOwn(propertyTypes, type)) throw new Error('Choose a property type.')
  if (!['room', 'bed'].includes(tracking)) throw new Error('Choose room or bed tracking.')
  return { name, type, tracking: type === 'hostel' ? tracking : 'room', address: address.trim(), notes: notes.trim() }
}

export function newSpace(property, { name = '', floor = '', bedCount }) {
  name = name.trim()
  if (!name || name.length > 100) throw new Error('Enter a space name up to 100 characters.')
  const count = Number(bedCount)
  const trackBeds = property.type === 'hostel' && property.tracking === 'bed'
  if (trackBeds && (!Number.isInteger(count) || count < 1 || count > 100)) {
    throw new Error('Enter a bed count from 1 to 100.')
  }
  return {
    name, floor: property.type === 'hostel' ? '' : floor.trim(),
    beds: trackBeds ? Array.from({ length: count }, (_, index) => 'Bed ' + (index + 1)) : [],
    status: 'vacant',
  }
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escape = value => value.replace(/[&<>"']/g, character => entities[character])

export function renderProperties(properties, message = '') {
  const cards = properties.map(property => {
    const hostel = property.type === 'hostel'
    const spaces = property.spaces.map(space =>
      '<li><strong>' + escape(space.name) + '</strong>' +
      (space.floor ? ' · ' + escape(space.floor) : '') +
      (space.beds.length ? '<ul>' + space.beds.map(bed => '<li>' + bed + ' · Vacant</li>').join('') + '</ul>' : ' · Vacant') +
      '</li>'
    ).join('')
    return `<section class="empty"><h2>${escape(property.name)}</h2>
    <p>${propertyTypes[property.type]}${property.address ? ' · ' + escape(property.address) : ''}</p>
    ${property.notes ? '<p>' + escape(property.notes) + '</p>' : ''}
    ${spaces ? '<ul class="spaces">' + spaces + '</ul>' : '<p>No spaces yet.</p>'}
    <details><summary>Add ${hostel ? 'a room' : 'a unit'}</summary>
    <form method="post" action="/properties/${property.id}/spaces">
    <label>${hostel ? 'Room' : 'Unit'} name <input name="name" required maxlength="100"></label>
    ${hostel ? (property.tracking === 'bed' ? '<label>Number of beds <input type="number" name="bedCount" min="1" max="100" required></label>' : '') : '<label>Floor (optional) <input name="floor" maxlength="100"></label>'}
    <button class="primary">Save ${hostel ? 'room' : 'unit'}</button></form></details></section>`
  }).join('')
  const options = Object.entries(propertyTypes).map(([type, label]) => '<option value="' + type + '">' + label + '</option>').join('')
  return `${message ? '<p role="alert">' + escape(message) + '</p>' : ''}
  <section class="empty" id="add-property"><h2>Add property</h2>
  <form method="post" action="/properties">
    <label>Property name <input name="name" required maxlength="100"></label>
    <label>Property type <select name="type">${options}</select></label>
    <label>Hostel tracking <select name="tracking"><option value="room">Whole room</option><option value="bed">Individual beds</option></select></label>
    <label>Address (optional) <input name="address" maxlength="300"></label>
    <label>Notes (optional) <textarea name="notes" maxlength="1000"></textarea></label>
    <button class="primary">Save property</button>
  </form></section>${cards}`
}
