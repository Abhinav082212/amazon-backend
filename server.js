const express = require('express');
const mysql = require('mysql');
const bodyParser = require('body-parser');
const session = require('express-session');
const cors = require('cors');
const path = require('path');

const app = express();

// ✅ Enable CORS for your frontend (GitHub Pages or localhost)
app.use(cors({
  origin: ['https://abhinav082212.github.io', 'http://localhost:5500'], // allow GitHub Pages + local
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true
}));

app.use(bodyParser.json());
app.use(session({
  secret: 'secret_change',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

// ✅ Database helper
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

// ✅ Auth middleware
function requireLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  return res.status(401).json({ error: 'unauthenticated' });
}

// ✅ REGISTER
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'missing fields' });

  try {
    await queryDB('INSERT INTO users (username, password) VALUES (?, ?)', [username, password]);
    res.json({ ok: true, message: 'Registration successful' });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ LOGIN
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const rows = await queryDB('SELECT id, username FROM users WHERE username=? AND password=?', [username, password]);
    if (!rows.length) return res.status(401).json({ error: 'Invalid username or password' });

    req.session.user = { id: rows[0].id, username: rows[0].username };
    req.session.cart = req.session.cart || [];
    req.session.pay = req.session.pay || { balance: 500 };

    res.json({ ok: true, message: 'Login successful' });
  } catch (err) {
    console.error('Login error:', err);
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
    const rows = await queryDB('SELECT id, name, price, image FROM products');
    rows.forEach(p => {
      if (!p.image || !p.image.trim()) {
        p.image = `https://picsum.photos/seed/${p.id}/400/300`;
      }
    });
    res.json(rows);
  } catch (err) {
    console.error('Products error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ CART - GET
app.get('/api/cart', requireLogin, (req, res) => {
  req.session.cart = req.session.cart || [];
  res.json(req.session.cart);
});

// ✅ CART - ADD/UPDATE
app.post('/api/cart/add', requireLogin, async (req, res) => {
  let { id, qty } = req.body;
  id = Number(id);
  qty = Number(qty) || 1;

  try {
    const rows = await queryDB('SELECT id, name, price, image FROM products WHERE id=?', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Product not found' });

    const product = rows[0];
    if (!product.image || !product.image.trim()) {
      product.image = `https://picsum.photos/seed/${product.id}/400/300`;
    }

    req.session.cart = req.session.cart || [];
    const existing = req.session.cart.find(x => x.product_id === product.id);
    if (existing) {
      existing.qty = qty;
      if (existing.qty <= 0)
        req.session.cart = req.session.cart.filter(x => x.product_id !== product.id);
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
    console.error('Cart add error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ CHECKOUT
app.post('/api/checkout', requireLogin, async (req, res) => {
  const cart = req.session.cart || [];
  if (cart.length === 0)
    return res.status(400).json({ error: 'Cart is empty' });

  const amount = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const { method } = req.body;

  try {
    const result = await queryDB(
      'INSERT INTO orders (user_id, amount, items) VALUES (?, ?, ?)',
      [req.session.user.id, amount, JSON.stringify(cart)]
    );
    req.session.cart = [];
    res.json({ ok: true, orderId: result.insertId, paidWith: method || 'unknown' });
  } catch (err) {
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ✅ Health check route
app.get('/', (req, res) => {
  res.send('Backend server running successfully 🚀');
});

const PORT = process.env.PORT || 9844;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
