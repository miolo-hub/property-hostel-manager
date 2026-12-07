import { DatabaseSync } from 'node:sqlite'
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
  const spaces = db.prepare('SELECT id, data FROM spaces WHERE property_id = ? ORDER BY id')
  const insertProperty = db.prepare('INSERT INTO properties (data) VALUES (?)')
  const insertSpace = db.prepare('INSERT INTO spaces (property_id, data) VALUES (?, ?)')

  const findSpace = db.prepare('SELECT id, data FROM spaces WHERE property_id = ? AND id = ?')
  const listAreas = db.prepare('SELECT id, data FROM flat_areas WHERE space_id = ? ORDER BY id')
  const insertArea = db.prepare('INSERT INTO flat_areas (space_id, name_key, data) VALUES (?, ?, ?) ON CONFLICT (space_id, name_key) DO NOTHING')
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
    hasSpace: (propertyId, spaceId) => Boolean(findSpace.get(propertyId, spaceId)),
    addArea: (spaceId, area) => insertArea.run(spaceId, area.name.normalize('NFKC').toLowerCase(), JSON.stringify(area)).changes === 1,
    find: id => { const row = find.get(id); return row && decode(row) },
    addProperty: property => insertProperty.run(JSON.stringify(property)),
    addSpace: (id, space) => insertSpace.run(id, JSON.stringify(space)),
    close: () => db.close(),
  }
}
