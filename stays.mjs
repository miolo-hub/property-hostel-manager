import { methods, parsePaise, validDate } from './rent.mjs'

const dayMs = 86_400_000
export const stayTypes = { daily: 'Daily', monthly: 'Monthly' }

export function validTime(value = '') {
  return /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) && validDate(value.slice(0, 10))
}

export function overlaps(start, end, otherStart, otherEnd) {
  return start < otherEnd && otherStart < end
}

export function stayCharge(start, end, type, rate) {
  if (!validTime(start) || !validTime(end) || start >= end) throw new Error('Checkout must be after check-in.')
  if (!Object.hasOwn(stayTypes, type) || !rate) throw new Error('Choose a stay type and positive rate.')
  if (type === 'daily') {
    const total = Math.ceil((Date.parse(end + 'Z') - Date.parse(start + 'Z')) / dayMs) * rate
    if (!Number.isSafeInteger(total)) throw new Error('Choose a shorter stay or lower rate.')
    return total
  }
  const [year, month, day] = start.slice(0, 10).split('-').map(Number)
  const [endYear, endMonth] = end.slice(0, 7).split('-').map(Number)
  const elapsed = (endYear - year) * 12 + endMonth - month
  const lastDay = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate()
  const anniversary = end.slice(0, 7) + '-' + String(Math.min(day, lastDay)).padStart(2, '0') + start.slice(10)
  return Math.max(1, elapsed + Number(end > anniversary)) * rate
}

export function stayInput(fields) {
  const name = (fields.name ?? '').trim()
  const phone = (fields.phone ?? '').trim()
  if (!name || name.length > 100) throw new Error('Enter a guest name up to 100 characters.')
  if (!/^[+\d][\d ()-]{6,24}$/.test(phone) || phone.replace(/\D/g, '').length < 7) throw new Error('Enter a valid phone number.')
  const notes = (fields.notes ?? '').trim()
  if (notes.length > 1000) throw new Error('Keep the stay notes to 1,000 characters.')
  const { checkIn, checkOut, stayType, location } = fields
  const rate = parsePaise(fields.rate)
  const received = parsePaise(fields.received || '0')
  const deposit = parsePaise(fields.deposit || '0')
  const total = stayCharge(checkIn, checkOut, stayType, rate)
  if (received > total) throw new Error('The amount received exceeds the stay charge.')
  const method = Object.hasOwn(methods, fields.method) ? fields.method : undefined
  return { name, phone, notes, method, checkIn, checkOut, stayType, location, rate, received, deposit, total }
}

export function stayStatus(stay, date, today) {
  const start = stay.checkIn.slice(0, 10)
  const end = stay.checkOut.slice(0, 10)
  if (date < start || (stay.departed && date >= stay.departed)) return null
  if (stay.state === 'occupied' && date === today && date >= end) return 'Checkout due'
  if (date > end || (date === end && stay.checkOut.endsWith('T00:00'))) return null
  if (date === end && (stay.arrived || date > today)) return 'Checkout due'
  return stay.arrived && date >= stay.arrived ? 'Occupied' : 'Reserved'
}
