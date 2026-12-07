import { DatabaseSync } from 'node:sqlite'

export function createStore(filename = ':memory:') {
  const db = new DatabaseSync(filename)
  db.exec(`CREATE TABLE IF NOT EXISTS properties (
    id INTEGER PRIMARY KEY, data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS spaces (
    id INTEGER PRIMARY KEY, property_id INTEGER NOT NULL REFERENCES properties(id), data TEXT NOT NULL
  );`)
  const all = db.prepare('SELECT id, data FROM properties ORDER BY id')
  const find = db.prepare('SELECT id, data FROM properties WHERE id = ?')
  const spaces = db.prepare('SELECT id, data FROM spaces WHERE property_id = ? ORDER BY id')
  const insertProperty = db.prepare('INSERT INTO properties (data) VALUES (?)')
  const insertSpace = db.prepare('INSERT INTO spaces (property_id, data) VALUES (?, ?)')
  const decode = row => ({ ...JSON.parse(row.data), id: row.id })
  return {
    list: () => all.all().map(row => ({ ...decode(row), spaces: spaces.all(row.id).map(decode) })),
    find: id => { const row = find.get(id); return row && decode(row) },
    addProperty: property => insertProperty.run(JSON.stringify(property)),
    addSpace: (id, space) => insertSpace.run(id, JSON.stringify(space)),
    close: () => db.close(),
  }
}
