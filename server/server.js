const express = require("express");
const app = express();
const cors = require("cors");
app.use(express.json());
app.use(cors());
app.set("trust proxy", 1);

app.get("/", function (req, res) {
  res.send("مرحبا من سيرفر البنيان");
});
const fs = require("fs");
const path = require("path");
const db = require("./db");
const ADMIN_KEY = process.env.ADMIN_KEY;
app.get("/api/products", function (req, res) {
    const products = db.prepare("SELECT * FROM products").all();
  res.json(products);
});
const failedAttempts = new Map();
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function requireAdmin(req, res, next) {
  const ip = req.ip;
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (entry && now - entry.first < WINDOW_MS && entry.count >= MAX_FAILS) {
    return res.status(429).json({ error: "محاولات كثيرة، حاول بعد قليل" });
  }
  if (!ADMIN_KEY || req.headers["x-admin-key"] !== ADMIN_KEY) {
    if (!entry || now - entry.first >= WINDOW_MS) {
      failedAttempts.set(ip, { count: 1, first: now });
    } else {
      entry.count += 1;
    }
    return res.status(401).json({ error: "غير مصرح" });
  }
  failedAttempts.delete(ip);
  next();
}
const crypto = require("crypto");
const sessions = new Map();
const SESSION_MS = 8 * 60 * 60 * 1000;

app.post("/api/login", requireAdmin, function (req, res) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, Date.now() + SESSION_MS);
  res.json({ token });
});
function requireAuth(req, res, next) {
  const token = req.headers["x-session-token"];
  if (!token) {
    return requireAdmin(req, res, next);
  }
  const expires = sessions.get(token);
  if (expires && Date.now() < expires) {
    return next();
  }
  sessions.delete(token);
  res.status(401).json({ error: "انتهت الجلسة، ادخل من جديد" });
}
app.get("/api/stock", requireAuth, function (req, res) {
  res.json(db.prepare("SELECT * FROM stock").all());
});

app.put("/api/stock/:id", requireAuth, function (req, res) {
  const qty = Number(req.body.qty);
  const buyPrice = Number(req.body.buy_price);
  if (!Number.isInteger(qty) || qty < 0 || !(buyPrice >= 0)) {
    return res.status(400).json({ error: "تأكد من الكمية وسعر الشراء" });
  }
  const product = db.prepare("SELECT id FROM products WHERE id = ?").get(req.params.id);
  if (!product) {
    return res.status(404).json({ error: "المنتج غير موجود" });
  }
  db.prepare(
    "INSERT INTO stock (product_id, qty, buy_price) VALUES (?, ?, ?) " +
    "ON CONFLICT(product_id) DO UPDATE SET qty = excluded.qty, buy_price = excluded.buy_price"
  ).run(product.id, qty, buyPrice);
  logAction("stock", product.id, "qty " + qty);
  res.json({ product_id: product.id, qty, buy_price: buyPrice });
});
const orderTimes = new Map();

app.post("/api/orders", function (req, res) {
  const now = Date.now();
  const recent = (orderTimes.get(req.ip) || []).filter(function (t) {
    return now - t < 10 * 60 * 1000;
  });
  const waiting = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'new'").get().n;
  if (recent.length >= 10 || waiting >= 200) {
    return res.status(429).json({ error: "طلبات كثيرة، حاول بعدين" });
  }
  const items = req.body.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    return res.status(400).json({ error: "طلب غير صحيح" });
  }
  const find = db.prepare("SELECT id, name, price, available FROM products WHERE id = ?");
  const lines = [];
  let total = 0;
  for (const item of items) {
    const qty = Number(item && item.qty);
    const p = find.get(Number(item && item.id));
    if (!p || p.available === 0 || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      return res.status(400).json({ error: "طلب غير صحيح" });
    }
    lines.push({ id: p.id, name: p.name, price: p.price, qty });
    total += p.price * qty;
  }
  recent.push(now);
  orderTimes.set(req.ip, recent);
  const result = db
    .prepare("INSERT INTO orders (at, items, total) VALUES (?, ?, ?)")
    .run(new Date().toISOString(), JSON.stringify(lines), total);
  res.status(201).json({ id: Number(result.lastInsertRowid), total });
});
app.get("/api/orders", requireAuth, function (req, res) {
  res.json(db.prepare("SELECT * FROM orders WHERE status = 'new' ORDER BY id DESC").all());
});

app.put("/api/orders/:id", requireAuth, function (req, res) {
  const status = req.body.status;
  if (status !== "sold" && status !== "cancelled") {
    return res.status(400).json({ error: "حالة غير صحيحة" });
  }
  const order = db.prepare("SELECT * FROM orders WHERE id = ? AND status = 'new'").get(req.params.id);
  if (!order) {
    return res.status(404).json({ error: "الطلب غير موجود أو متعالج" });
  }
  db.exec("BEGIN");
  try {
    if (status === "sold") {
      const reduce = db.prepare("UPDATE stock SET qty = MAX(0, qty - ?) WHERE product_id = ?");
      JSON.parse(order.items).forEach(function (line) {
        reduce.run(line.qty, line.id);
      });
    }
    db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, order.id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    return res.status(500).json({ error: "ما تغير شي، صار خطأ" });
  }
  logAction("order " + status, null, "order " + order.id);
  res.json({ id: order.id, status });
});
app.post("/api/sales", requireAuth, function (req, res) {
  const items = req.body.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return res.status(400).json({ error: "فاتورة غير صحيحة" });
  }
  const find = db.prepare("SELECT id, name, price FROM products WHERE id = ?");
  const findStock = db.prepare("SELECT buy_price FROM stock WHERE product_id = ?");
  const lines = [];
  let total = 0;
  for (const item of items) {
    const qty = Number(item && item.qty);
    const p = find.get(Number(item && item.id));
    if (!p || !Number.isInteger(qty) || qty < 1 || qty > 9999) {
      return res.status(400).json({ error: "فاتورة غير صحيحة" });
    }
    const s = findStock.get(p.id);
    lines.push({ id: p.id, name: p.name, price: p.price, buy: s ? s.buy_price : 0, qty });
    total += p.price * qty;
  }
  let id;
  db.exec("BEGIN");
  try {
    const result = db
      .prepare("INSERT INTO orders (at, items, total, status) VALUES (?, ?, ?, 'counter')")
      .run(new Date().toISOString(), JSON.stringify(lines), total);
    id = Number(result.lastInsertRowid);
    const reduce = db.prepare("UPDATE stock SET qty = MAX(0, qty - ?) WHERE product_id = ?");
    lines.forEach(function (line) {
      reduce.run(line.qty, line.id);
    });
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    return res.status(500).json({ error: "ما انحفظ البيع" });
  }
  logAction("sale", null, "order " + id);
  res.status(201).json({ id, total });
});
app.get("/api/sales/today", requireAuth, function (req, res) {
  res.json(db.prepare(
    "SELECT * FROM orders WHERE status = 'counter' AND date(at, '+3 hours') = date('now', '+3 hours') ORDER BY id DESC"
  ).all());
});

app.put("/api/sales/:id/cancel", requireAuth, function (req, res) {
  const sale = db.prepare("SELECT * FROM orders WHERE id = ? AND status = 'counter'").get(req.params.id);
  if (!sale) {
    return res.status(404).json({ error: "الفاتورة غير موجودة أو ملغية" });
  }
  db.exec("BEGIN");
  try {
    const restore = db.prepare("UPDATE stock SET qty = qty + ? WHERE product_id = ?");
    JSON.parse(sale.items).forEach(function (line) {
      restore.run(line.qty, line.id);
    });
    db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(sale.id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    return res.status(500).json({ error: "ما انلغت الفاتورة" });
  }
  logAction("sale cancelled", null, "order " + sale.id);
  res.json({ id: sale.id });
});
app.post("/api/prices", requireAuth, function (req, res) {
  const category = req.body.category;
  const percent = Number(req.body.percent);
  if (!category || !percent || percent < -50 || percent > 50) {
    return res.status(400).json({ error: "تأكد من التصنيف والنسبة" });
  }
  const rows = db.prepare("SELECT id, name, price FROM products WHERE category = ?").all(category);
  const changes = rows.map(function (p) {
    const rounded = Math.round((p.price * (100 + percent)) / 100 / 250) * 250;
    return { id: p.id, name: p.name, oldPrice: p.price, newPrice: rounded > 0 ? rounded : p.price };
  });
  if (req.body.apply === true) {
    const update = db.prepare("UPDATE products SET price = ? WHERE id = ?");
    db.exec("BEGIN");
    try {
      changes.forEach(function (c) {
        update.run(c.newPrice, c.id);
      });
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      return res.status(500).json({ error: "ما تغير شي، صار خطأ" });
    }
    logAction("prices", null, category + " " + percent + "%");
  }
  res.json({ applied: req.body.apply === true, changes });
});
app.post("/api/products", requireAuth, function (req, res) {
  const { name, description, price, category, image } = req.body;
  const result = db
    .prepare("INSERT INTO products (name, description, price, category, image) VALUES (?, ?, ?, ?, ?)")
    .run(name, description, price, category, image || null);
  logAction("add", Number(result.lastInsertRowid), name);
  res.status(201).json({ id: result.lastInsertRowid, name, description, price, category, image: image || null });
});
app.delete("/api/products/:id", requireAuth, function (req, res) {
  const existing = db.prepare("SELECT name FROM products WHERE id = ?").get(req.params.id);
  const result = db.prepare("DELETE FROM products WHERE id = ?").run(req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: "المنتج غير موجود" });
  }
  logAction("delete", Number(req.params.id), existing ? existing.name : null);
  res.json({ deleted: req.params.id });
});
app.put("/api/products/:id/available", requireAuth, function (req, res) {
  const value = req.body.available ? 1 : 0;
  const result = db.prepare("UPDATE products SET available = ? WHERE id = ?").run(value, req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: "المنتج غير موجود" });
  }
  logAction(value ? "available" : "unavailable", Number(req.params.id), null);
  res.json({ id: Number(req.params.id), available: value });
});
app.put("/api/products/:id", requireAuth, function (req, res) {
  const { name, description, price, category, image } = req.body;
  const result = db
    .prepare("UPDATE products SET name = ?, description = ?, price = ?, category = ?, image = ? WHERE id = ?")
    .run(name, description, price, category, image || null, req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: "المنتج غير موجود" });
  }
  res.json({ id: Number(req.params.id), name, description, price, category, image: image || null });
  logAction("edit", Number(req.params.id), name);
});
app.get("/api/backup", requireAuth, function (req, res) {
  const products = db.prepare("SELECT * FROM products").all();
  res.setHeader("Content-Disposition", "attachment; filename=backup.json");
  const stock = db.prepare("SELECT * FROM stock").all();
res.json({ createdAt: new Date().toISOString(), products: products, stock: stock });
});

app.get("/api/audit", requireAuth, function (req, res) {
  const rows = db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 50").all();
  res.json(rows);
});
function makeBackup() {
  const dbPath = process.env.DB_PATH || "shop.db";
  const dir = path.join(path.dirname(dbPath), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "shop-" + new Date().toISOString().slice(0, 10) + ".db");
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
  db.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'");
  const old = fs.readdirSync(dir).filter(function (f) {
    return /^shop-\d{4}-\d{2}-\d{2}\.db$/.test(f);
  }).sort();
  while (old.length > 7) {
    fs.unlinkSync(path.join(dir, old.shift()));
  }
  console.log("Backup saved: " + file);
}

try {
  makeBackup();
} catch (err) {
  console.log("Backup failed:", err.message);
}
setInterval(function () {
  try {
    makeBackup();
  } catch (err) {
    console.log("Backup failed:", err.message);
  }
}, 24 * 60 * 60 * 1000);
const productCount = db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
if (productCount === 0) {
  const seedPath = path.join(__dirname, "products-seed.json");
  if (fs.existsSync(seedPath)) {
    const items = JSON.parse(fs.readFileSync(seedPath, "utf8"));
    const insert = db.prepare("INSERT INTO products (id, name, description, price, category, image) VALUES (?, ?, ?, ?, ?, ?)");
    try {
      db.exec("BEGIN");
      items.forEach(function (p) {
        insert.run(p.id, p.name, p.description || null, p.price, p.category || null, p.image || null);
      });
      db.exec("COMMIT");
      console.log("Seeded " + items.length + " products");
    } catch (err) {
      db.exec("ROLLBACK");
      console.log("Seed failed:", err.message);
    }
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, function () {
  console.log("Server running on port " + PORT);
});
function logAction(action, productId, details) {
  try {
    db.prepare("INSERT INTO audit_log (at, action, product_id, details) VALUES (?, ?, ?, ?)")
      .run(new Date().toISOString(), action, productId || null, details || null);
  } catch (err) {
    console.log("Audit log failed:", err.message);
  }
}
