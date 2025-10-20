// ✅ Import dependencies
const express = require('express');
const mysql = require('mysql');
const bodyParser = require('body-parser');
const session = require('express-session');

const app = express();

// ✅ Basic Middleware
app.use(bodyParser.json());
app.use(session({
  secret: 'super_secret_key',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

// ✅ Manual headers to allow GitHub Pages (no cors package needed)
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', 'https://abhinav082212.github.io'); // your frontend domain
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// ✅ MySQL Database helper
function queryDB(sql, values = []) {
  return new Promise((resolve, reject) => {
    const connection = mysql.createConnection({
      host: 'sql12.freesqldatabase.com',
      user: 'sql12802679',
      password: '4MILvy77BL',
      database: 'sql12802679',
      port: 3306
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

// ✅ Check login middleware
function requireLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: 'Please login first' });
}

// ✅ REGISTER
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'Missing username or password' });

  try {
    await queryDB('INSERT INTO users (username, password) VALUES (?, ?)', [username, password]);
    res.json({ ok: true, message: 'Registration successful 🎉' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ LOGIN
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const users = await queryDB('SELECT * FROM users WHERE username=? AND password=?', [username, password]);
    if (!users.length) return res.status(401).json({ error: 'Invalid credentials' });

    req.session.user = { id: users[0].id, username: users[0].username };
    req.session.cart = [];
    res.json({ ok: true, message: 'Login successful 🚀' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ LOGOUT
app.get('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true, message: 'Logged out' }));
});

// ✅ PRODUCTS
app.get('/api/products', async (req, res) => {
  try {
    const products = await queryDB('SELECT * FROM products');
    res.json(products);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ CART - GET
app.get('/api/cart', requireLogin, (req, res) => {
  res.json(req.session.cart || []);
});

// ✅ CART - ADD
app.post('/api/cart/add', requireLogin, async (req, res) => {
  const { id, qty } = req.body;
  try {
    const rows = await queryDB('SELECT * FROM products WHERE id=?', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Product not found' });

    const product = rows[0];
    req.session.cart = req.session.cart || [];

    const existing = req.session.cart.find(p => p.id === id);
    if (existing) {
      existing.qty = qty;
    } else {
      req.session.cart.push({ ...product, qty });
    }

    res.json({ ok: true, cart: req.session.cart });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ CHECKOUT
app.post('/api/checkout', requireLogin, async (req, res) => {
  const { method } = req.body;
  const cart = req.session.cart || [];
  if (!cart.length) return res.status(400).json({ error: 'Cart is empty' });

  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  try {
    await queryDB('INSERT INTO orders (user_id, amount, items) VALUES (?, ?, ?)', [
      req.session.user.id,
      total,
      JSON.stringify(cart)
    ]);
    req.session.cart = [];
    res.json({ ok: true, message: `Order placed successfully using ${method}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ Root route
app.get('/', (req, res) => {
  res.send('Backend running fine 🚀');
});

// ✅ Start server
const PORT = process.env.PORT || 9844;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
