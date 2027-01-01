const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.DB_PATH || 'shop.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    category TEXT,
    image TEXT
  )
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    action TEXT NOT NULL,
    product_id INTEGER,
    details TEXT
  )
`);
const columns = db.prepare("PRAGMA table_info(products)").all();
const hasAvailable = columns.some(function (c) {
  return c.name === "available";
});
if (!hasAvailable) {
  db.exec("ALTER TABLE products ADD COLUMN available INTEGER NOT NULL DEFAULT 1");
}
db.exec(`
  CREATE TABLE IF NOT EXISTS stock (
    product_id INTEGER PRIMARY KEY,
    qty INTEGER NOT NULL DEFAULT 0,
    buy_price REAL NOT NULL DEFAULT 0
  )
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    items TEXT NOT NULL,
    total REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'new'
  )
`);
module.exports = db;