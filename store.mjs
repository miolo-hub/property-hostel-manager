import { DatabaseSync } from 'node:sqlite'
import { transaction } from './db-transaction.mjs'

const normalizedName = name => name.normalize('NFKC').toLowerCase()
import { createRentStore } from './rent-store.mjs'
import { createStayStore } from './stay-store.mjs'
import { createDepositStore } from './deposits.mjs'
import { createExpenseStore } from './money.mjs'
import { createSettingsStore } from './reports.mjs'

export function createStore(filename = ':memory:') {
  const db = new DatabaseSync(filename)
  db.exec(`CREATE TABLE IF NOT EXISTS properties (
    id INTEGER PRIMARY KEY, data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS spaces (
    id INTEGER PRIMARY KEY, property_id INTEGER NOT NULL REFERENCES properties(id), data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS flat_areas (
    id INTEGER PRIMARY KEY,
    space_id INTEGER NOT NULL REFERENCES spaces(id),
    name_key TEXT NOT NULL,
    data TEXT NOT NULL,
    UNIQUE (space_id, name_key)
  );`)
  const all = db.prepare('SELECT id, data FROM properties ORDER BY id')
  const find = db.prepare('SELECT id, data FROM properties WHERE id = ?')
  const spaces = db.prepare("SELECT id, data FROM spaces WHERE property_id = ? AND json_extract(data, '$.archived') IS NULL ORDER BY id")
  const insertProperty = db.prepare('INSERT INTO properties (data) VALUES (?)')
  const insertSpace = db.prepare('INSERT INTO spaces (property_id, data) VALUES (?, ?)')

  const findSpace = db.prepare("SELECT id, data FROM spaces WHERE property_id = ? AND id = ? AND json_extract(data, '$.archived') IS NULL")
  const listAreas = db.prepare("SELECT id, data FROM flat_areas WHERE space_id = ? AND json_extract(data, '$.archived') IS NULL ORDER BY id")
  const insertArea = db.prepare('INSERT INTO flat_areas (space_id, name_key, data) VALUES (?, ?, ?) ON CONFLICT (space_id, name_key) DO NOTHING')
  const findArea = db.prepare("SELECT id, data FROM flat_areas WHERE space_id = ? AND id = ? AND json_extract(data, '$.archived') IS NULL")
  const areaNamed = db.prepare('SELECT id FROM flat_areas WHERE space_id = ? AND name_key = ? AND id != ?')
  const renameArea = db.prepare("UPDATE flat_areas SET name_key = ?, data = json_set(data, '$.name', ?) WHERE id = ?")
  const renameFlat = db.prepare("UPDATE spaces SET data = json_set(data, '$.name', ?) WHERE id = ?")
  const archiveArea = db.prepare("UPDATE flat_areas SET name_key = char(0) || id, data = json_set(data, '$.archived', 1) WHERE id = ?")
  const archiveFlat = db.prepare("UPDATE spaces SET data = json_set(data, '$.archived', 1) WHERE id = ?")

  function manageSpace(propertyId, spaceId, areaId, operation, name) {
    return transaction(db, () => {
      if (find.get(propertyId) && findSpace.get(propertyId, spaceId) && (!areaId || findArea.get(spaceId, areaId))) {
        if (operation === 'rename') {
          const key = normalizedName(name)
          const duplicate = areaId ? areaNamed.get(spaceId, key, areaId) :
            spaces.all(propertyId).some(row => row.id !== spaceId && normalizedName(JSON.parse(row.data).name) === key)
          if (duplicate) return { status: 409, message: 'That name is already used here.' }
          if (areaId) renameArea.run(key, name, areaId)
          else renameFlat.run(name, spaceId)
          return { status: 303 }
        }
        const prefix = String(spaceId) + (areaId ? '/area/' + areaId + '/' : '/')
        const direct = areaId ? '' : String(spaceId)
        const hasOccupancy = table => db.prepare(`SELECT 1 FROM ${table}
          WHERE location = ? OR substr(location, 1, length(?)) = ? LIMIT 1`).get(direct, prefix, prefix)
        const expenses = db.prepare(`SELECT json_extract(data, '$.target') AS target FROM expenses
          WHERE json_extract(data, '$.propertyId') = ?`).all(propertyId)
        const groups = areaId ? ['area:' + areaId] :
          ['space:' + spaceId, ...listAreas.all(spaceId).map(row => 'area:' + row.id)]
        const hasExpenses = expenses.some(({ target }) => target && (target === direct || target.startsWith(prefix) || groups.includes(target)))
        if (hasExpenses || hasOccupancy('monthly_tenants') || hasOccupancy('hostel_stays')) {
          return { status: 409, message: 'This space has tenant, booking or expense history. You can rename it.' }
        }
        if (areaId) archiveArea.run(areaId)
        else archiveFlat.run(spaceId)
        return { status: 303 }
      }
      return { status: 404, message: 'Flat or area not found.' }
    })
  }


  const decode = row => ({ ...JSON.parse(row.data), id: row.id })
  const deposits = createDepositStore(db)
  return {
    expenses: createExpenseStore(db),
    settings: createSettingsStore(db),
    rent: createRentStore(db, deposits),
    stays: createStayStore(db, deposits),
    list: () => all.all().map(row => ({
      ...decode(row),
      spaces: spaces.all(row.id).map(space => ({
        ...decode(space),
        areas: listAreas.all(space.id).map(decode),
      })),
    })),
    manageSpace,
    hasSpace: (propertyId, spaceId) => Boolean(findSpace.get(propertyId, spaceId)),
    addArea: (spaceId, area) => insertArea.run(spaceId, normalizedName(area.name), JSON.stringify(area)).changes === 1,
    find: id => { const row = find.get(id); return row && decode(row) },
    addProperty: property => insertProperty.run(JSON.stringify(property)),
    addSpace: (id, space) => insertSpace.run(id, JSON.stringify(space)),
    close: () => db.close(),
  }
}
