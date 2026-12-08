export const methods = { cash: 'Cash', transfer: 'Bank transfer', upi: 'UPI', other: 'Other' }
const monthPattern = /^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/

export const validMonth = value => monthPattern.test(value)
export const validDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !validMonth(value.slice(0, 7))) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
}

export function dayInIndia() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const fields = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return fields.year + '-' + fields.month + '-' + fields.day
}

export function parsePaise(value = '') {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) throw new Error('Enter a rupee amount with up to two decimal places.')
  const [rupees, fraction = ''] = value.split('.')
  return Number(rupees) * 100 + Number(fraction.padEnd(2, '0'))
}

export function dueDate(month, dueDay, moveIn) {
  const [year, number] = month.split('-').map(Number)
  const day = Math.min(dueDay, new Date(Date.UTC(year, number, 0)).getUTCDate())
  const scheduled = month + '-' + String(day).padStart(2, '0')
  return scheduled < moveIn ? moveIn : scheduled
}

export function rentForMonth(terms, month) {
  return terms.findLast(term => term.month <= month)?.rent ?? 0
}

export function tenantContact(fields) {
  const phone = (fields.phone ?? '').trim()
  const guardianPhone = (fields.guardianPhone ?? '').trim()
  const aadhaarLastFour = (fields.aadhaarLastFour ?? '').trim()
  const officeAddress = (fields.officeAddress ?? '').trim()
  const validPhone = value => /^[+\d][\d ()-]{6,24}$/.test(value) && value.replace(/\D/g, '').length >= 7
  if (!validPhone(phone)) throw new Error('Enter a valid tenant phone number.')
  if (guardianPhone && !validPhone(guardianPhone)) throw new Error('Enter a valid parent or guardian phone number.')
  if (aadhaarLastFour && !/^\d{4}$/.test(aadhaarLastFour)) throw new Error('Enter only the last four digits of Aadhaar.')
  if (officeAddress.length > 500) throw new Error('Keep the office address to 500 characters.')
  const name = fields.name?.trim()
  const notes = fields.notes?.trim()
  if (name !== undefined && (!name || name.length > 100)) throw new Error('Enter a name up to 100 characters.')
  if (notes && notes.length > 1000) throw new Error('Keep tenant notes to 1,000 characters.')
  return { phone, guardianPhone, aadhaarLastFour, ...(Object.hasOwn(fields, 'officeAddress') ? { officeAddress } : {}),
    ...(name !== undefined ? { name } : {}), ...(notes !== undefined ? { notes } : {}) }
}


export function tenantInput(fields, today) {
  const name = (fields.name ?? '').trim()
  const dueDay = Number(fields.dueDay)
  const rent = parsePaise(fields.rent)
  const joiningDate = fields.moveIn ?? ''
  const moveIn = joiningDate || today
  const deposit = parsePaise(fields.deposit || '0')
  const depositUnknown = !fields.deposit
  if (!name || name.length > 100) throw new Error('Enter a name up to 100 characters.')
  if (!validDate(moveIn)) throw new Error('Enter a valid move-in date.')
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) throw new Error('Enter a rent due day from 1 to 31.')
  if (!rent) throw new Error('Rent must be greater than zero.')
  const advance = fields.advanceAmount ? paymentInput({
    date: today, method: fields.advanceMethod, month: fields.advanceMonth, amount: fields.advanceAmount,
  }, today) : null
  if (advance && (advance.allocations[0].month <= today.slice(0, 7) ||
      advance.allocations[0].month < moveIn.slice(0, 7) || advance.allocations[0].amount > rent)) {
    throw new Error('Apply advance rent to a future month in this tenancy, up to one month’s rent.')
  }
  return { name, ...tenantContact(fields), moveIn, joiningDate, dueDay, deposit, depositUnknown, notes: (fields.notes ?? '').trim(), rent, advance }
}

export function paymentInput(fields, today) {
  if (!validDate(fields.date ?? '') || fields.date > today) throw new Error('Enter a payment date on or before today.')
  if (!Object.hasOwn(methods, fields.method)) throw new Error('Choose a payment method.')
  const allocations = [{ month: fields.month, amount: parsePaise(fields.amount) }]
  for (const [monthKey, amountKey] of [['secondMonth', 'secondAmount'], ['thirdMonth', 'thirdAmount']]) {
    if (fields[monthKey] || fields[amountKey]) allocations.push({ month: fields[monthKey], amount: parsePaise(fields[amountKey]) })
  }
  if (allocations.some(item => !validMonth(item.month) || !item.amount)) throw new Error('Enter a valid month and a positive amount for each allocation.')
  if (new Set(allocations.map(item => item.month)).size !== allocations.length) throw new Error('Use each rent month once per payment.')
  return { date: fields.date, method: fields.method, allocations }
}

export function locationKey(spaceId, bedNumber, areaId) {
  const space = String(spaceId)
  if (!bedNumber) return space
  return space + (areaId ? '/area/' + areaId : '') + '/bed/' + bedNumber
}

export function availableLocations(properties) {
  return properties.flatMap(property => property.spaces.flatMap(space => {
    const prefix = property.name + ' · ' + space.name
    if (property.tracking === 'flat') {
      return space.areas.flatMap(area => area.beds.map((bed, index) => ({
        propertyId: property.id, key: locationKey(space.id, index + 1, area.id), label: prefix + ' · ' + area.name + ' · ' + bed,
      })))
    }
    if (space.beds.length) {
      return space.beds.map((bed, index) => ({ propertyId: property.id, key: locationKey(space.id, index + 1), label: prefix + ' · ' + bed }))
    }
    return [{ propertyId: property.id, key: locationKey(space.id), label: prefix }]
  }))
}
