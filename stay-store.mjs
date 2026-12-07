import { transaction } from './db-transaction.mjs'
import { stayCharge } from './stays.mjs'

export function createStayStore(db, deposits) {
  db.exec(`CREATE TABLE IF NOT EXISTS hostel_stays (
    id INTEGER PRIMARY KEY, location TEXT NOT NULL, check_in TEXT NOT NULL, check_out TEXT NOT NULL,
    state TEXT NOT NULL, arrived TEXT, departed TEXT, data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS hostel_stays_location ON hostel_stays(location, check_in, check_out);
  CREATE UNIQUE INDEX IF NOT EXISTS hostel_stays_occupied ON hostel_stays(location) WHERE state = 'occupied';`)
  const list = db.prepare('SELECT * FROM hostel_stays ORDER BY check_in DESC, id DESC')
  const find = db.prepare('SELECT * FROM hostel_stays WHERE id = ?')
  const conflict = db.prepare(`SELECT id FROM hostel_stays WHERE location = ? AND id != ?
    AND state != 'closed' AND check_in < ? AND check_out > ? LIMIT 1`)
  const tenancy = db.prepare(`SELECT id FROM monthly_tenants WHERE location = ?
    AND json_extract(data, '$.moveIn') || 'T00:00' < ?
    AND (moved_out IS NULL OR moved_out || 'T00:00' > ?) LIMIT 1`)
  const add = db.prepare("INSERT INTO hostel_stays (location, check_in, check_out, state, data) VALUES (?, ?, ?, 'reserved', ?)")
  const occupied = db.prepare("SELECT id FROM hostel_stays WHERE state = 'occupied' AND location = ?")
  const arrival = db.prepare("UPDATE hostel_stays SET state = 'occupied', arrived = ? WHERE id = ? AND state = 'reserved'")
  const departure = db.prepare("UPDATE hostel_stays SET state = 'closed', departed = ?, data = ? WHERE id = ? AND state = 'occupied'")
  const extension = db.prepare("UPDATE hostel_stays SET check_out = ?, data = ? WHERE id = ?")
  const decode = row => row && ({
    ...JSON.parse(row.data), id: row.id, location: row.location, checkIn: row.check_in,
    checkOut: row.check_out, state: row.state, arrived: row.arrived, departed: row.departed,
  })
  const blocked = (location, start, end, excluding = 0) =>
    Boolean(conflict.get(location, excluding, end, start) || tenancy.get(location, end, start))
  function initialDeposit(stay) {
    return stay.settlement ? [stay.settlement] : []
  }
  function profile(id) {
    const stay = decode(find.get(id))
    return stay && { ...stay, deposits: deposits.list('stay', id, initialDeposit(stay)) }
  }
  return {
    list: () => list.all().map(decode),
    profile,
    blocked,
    add(stay) {
      return transaction(db, () => {
        const { location, checkIn, checkOut, ...data } = stay
        if (blocked(location, checkIn, checkOut)) return null
        return add.run(location, checkIn, checkOut, JSON.stringify(data)).lastInsertRowid
      })
    },
    checkIn(id, date) {
      return transaction(db, () => {
        const stay = profile(id)
        if (stay.state !== 'reserved' || date < stay.checkIn.slice(0, 10) || date > stay.checkOut.slice(0, 10)) {
          throw new Error('Check in on a date within the reservation.')
        }
        if (occupied.get(stay.location)) throw new Error('This space still has a checked-in guest.')
        arrival.run(date, id)
      })
    },
    checkOut(id, date, settlement) {
      return transaction(db, () => {
        const row = find.get(id)
        const stay = decode(row)
        const { received, extra, refund, deduction, reason } = settlement
        if (stay.state !== 'occupied' || date < stay.arrived) throw new Error('Check in before recording checkout.')
        if (stay.received + received > stay.total + extra) throw new Error('The payment exceeds the balance due.')
        if (refund + deduction > stay.deposit) throw new Error('Refund and deduction exceed the deposit collected.')
        if (deduction && !reason) throw new Error('Enter a reason for the deposit deduction.')
        const data = JSON.parse(row.data)
        departure.run(date, JSON.stringify({ ...data, settlement: { ...settlement, date } }), id)
      })
    },
    settleDeposit(id, entry) {
      return transaction(db, () => {
        const stay = profile(id)
        if (!stay.departed || entry.date < stay.departed) throw new Error('Check out the guest before settling the deposit.')
        deposits.record('stay', id, stay.deposit, entry, initialDeposit(stay))
      })
    },
    extend(id, newEnd, today) {
      return transaction(db, () => {
        const row = find.get(id)
        const stay = decode(row)
        if (stay.state === 'closed' || newEnd <= stay.checkOut || newEnd.slice(0, 10) < today) throw new Error('Choose a later checkout for an open stay.')
        const total = stayCharge(stay.checkIn, newEnd, stay.stayType, stay.rate)
        if (blocked(stay.location, stay.checkOut, newEnd, id)) return false
        extension.run(newEnd, JSON.stringify({ ...JSON.parse(row.data), total }), id)
        return true
      })
    },
  }
}
