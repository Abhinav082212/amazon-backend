const express = require('express');
const mysql = require('mysql');
const bodyParser = require('body-parser');
const session = require('express-session');
const path = require('path');

const app = express();

app.use(bodyParser.json());
app.use(session({
  secret: 'secret_change',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

// Single query helper using env variables!
function queryDB(sql, values = []) {
  return new Promise((resolve, reject) => {
    const connection = mysql.createConnection({
      host: process.env.DB_HOST || 'sql12.freesqldatabase.com',
      user: process.env.DB_USER || 'sql12802679',
      password: process.env.DB_PASS || '4MILvy77BL',
      database: process.env.DB_NAME || 'sql12802679',
      port: process.env.DB_PORT || 3306,
      connectTimeout: 10000
    });
    connection.connect(err => {
      if (err) return reject(err);
      connection.query(sql, values, (err, results) => {
        connection.end();
        if (err) return reject(err);
        resolve(results);
      });
    });
  });
}

function requireLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: 'unauthenticated' });
}

// Register endpoint
app.post('/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'missing' });
  try {
    await queryDB('INSERT INTO users (username, password) VALUES (?, ?)', [username, password]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'db' });
  }
});

// Login endpoint
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const rows = await queryDB('SELECT id, username FROM users WHERE username=? AND password=?', [username, password]);
    if (!rows.length) return res.status(401).json({ error: 'invalid' });
    req.session.user = { id: rows[0].id, username: rows[0].username };
    req.session.cart = req.session.cart || [];
    req.session.pay = req.session.pay || { balance: 500 };
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'db' });
  }
});

app.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/login.html')));

// PRODUCTS ENDPOINT
app.get('/api/products', async (req, res) => {
  try {
    const rows = await queryDB('SELECT id, name, price, image FROM products');
    rows.forEach(product => {
      if (!product.image || !product.image.trim()) {
        product.image = 'https://picsum.photos/seed/' + product.id + '/400/300';
      }
    });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'db' });
  }
});

app.get('/api/cart', requireLogin, (req, res) => {
  req.session.cart = req.session.cart || [];
  res.json(req.session.cart);
});

app.post('/api/cart/add', requireLogin, async (req, res) => {
  let { id, qty } = req.body;
  id = Number(id);
  qty = Number(qty) || 1;
  try {
    const rows = await queryDB('SELECT id, name, price, image FROM products WHERE id=?', [id]);
    if (!rows.length) return res.status(404).json({ error: 'notfound' });
    const product = rows[0];
    if (!product.image || !product.image.trim()) {
      product.image = 'https://picsum.photos/seed/' + product.id + '/400/300';
    }
    req.session.cart = req.session.cart || [];
    const existing = req.session.cart.find(x => x.product_id === product.id);
    if (existing) {
      existing.qty = qty;
      if (existing.qty <= 0) req.session.cart = req.session.cart.filter(x => x.product_id !== product.id);
    } else if (qty > 0) {
      req.session.cart.push({
        product_id: product.id,
        name: product.name,
        price: Number(product.price),
        image: product.image,
        qty: qty
      });
    }
    res.json({ ok: true, cart: req.session.cart });
  } catch (err) {
    res.status(500).json({ error: 'db' });
  }
});

app.post('/api/checkout', requireLogin, async (req, res) => {
  const cart = req.session.cart || [];
  if (cart.length === 0) return res.status(400).json({ error: 'cart empty' });
  const amount = cart.reduce((s, item) => s + item.price * (item.qty || 1), 0);
  const { method } = req.body;
  try {
    const result = await queryDB(
      'INSERT INTO orders (user_id, amount, items) VALUES (?, ?, ?)',
      [req.session.user.id, amount, JSON.stringify(cart)]
    );
    req.session.cart = [];
    res.json({ ok: true, orderId: result.insertId, paidWith: method || 'unknown' });
  } catch (err) {
    res.status(500).json({ error: 'db' });
  }
});

const PORT = process.env.PORT || 9844;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
