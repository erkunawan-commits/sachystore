const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'data', 'db.json');

app.use(express.json({ limit: '20mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ── SSE Real-time broadcast ──────────────────────────────────────────────────
const clients = new Set();

function broadcast(event, data) {
  const msg = `event:${event}\ndata:${JSON.stringify(data)}\n\n`;
  clients.forEach(res => { try { res.write(msg); } catch { clients.delete(res); } });
}

app.get('/api/stream', (req, res) => {
  res.set({ 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', 'Connection':'keep-alive', 'Access-Control-Allow-Origin':'*' });
  res.flushHeaders();
  res.write('event:ping\ndata:{}\n\n');
  clients.add(res);
  req.on('close', () => clients.delete(res));
  // Keep-alive ping every 25s
  const ping = setInterval(() => { try { res.write('event:ping\ndata:{}\n\n'); } catch { clearInterval(ping); } }, 25000);
  req.on('close', () => clearInterval(ping));
});

// ── DB helpers ───────────────────────────────────────────────────────────────
function readDB() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return null; }
}
function writeDB(db) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}
function h(s) { return crypto.createHash('sha256').update(s + 'wp_salt_2024').digest('hex'); }
function uid() { return crypto.randomBytes(10).toString('hex'); }
function today() { return new Date().toISOString().split('T')[0]; }

function initDB() {
  if (readDB()) return;
  writeDB({
    settings: {
      company: 'WarehousePro', tagline: 'Monitoring Gudang', address: 'Jl. Gudang No. 1',
      phone: '021-12345678', email: 'admin@warehouse.com', logo: '', updatedAt: new Date().toISOString()
    },
    users: [
      { id:'u1', username:'admin',    password:h('admin123'), nama:'Administrator', email:'admin@wh.com',    role:'admin',    company:'WarehousePro', status:'aktif', created:today() },
      { id:'u2', username:'operator', password:h('op123'),    nama:'Budi Operator', email:'budi@wh.com',     role:'operator', company:'WarehousePro', status:'aktif', created:today() },
      { id:'u3', username:'client',   password:h('cl123'),    nama:'PT Maju Jaya',  email:'client@mj.com',   role:'client',   company:'PT Maju Jaya', status:'aktif', created:today() },
    ],
    sessions: {},
    barang: [
      { id:'B001', kode:'B001', nama:'Beras Premium 5kg', kat:'Sembako', sat:'Karung', stok:150, min:20, beli:65000,   jual:75000,  ket:'' },
      { id:'B002', kode:'B002', nama:'Gula Pasir 1kg',    kat:'Sembako', sat:'Kg',     stok:8,   min:30, beli:14000,   jual:16000,  ket:'' },
      { id:'B003', kode:'B003', nama:'Minyak Goreng 2L',  kat:'Sembako', sat:'Botol',  stok:80,  min:20, beli:28000,   jual:32000,  ket:'' },
      { id:'B004', kode:'B004', nama:'Laptop ASUS 14"',   kat:'Elektronik', sat:'Unit', stok:12, min:5,  beli:8500000, jual:9800000, ket:'' },
      { id:'B005', kode:'B005', nama:'Mouse Wireless',    kat:'Elektronik', sat:'Pcs',  stok:5,  min:10, beli:85000,   jual:120000, ket:'' },
    ],
    pj: [
      { id:'PJ001', nama:'Budi Santoso', jbt:'Kepala Gudang', div:'Logistik',     hp:'081234567890', email:'budi@wh.com', status:'aktif' },
      { id:'PJ002', nama:'Siti Rahayu',  jbt:'Admin Gudang',  div:'Administrasi', hp:'087654321098', email:'siti@wh.com', status:'aktif' },
    ],
    masuk: [], keluar: [], nota: [], notaSeq: 1
  });
}
initDB();

// ── Auth middleware ───────────────────────────────────────────────────────────
function auth(roles = []) {
  return (req, res, next) => {
    const db = readDB();
    const sess = db.sessions[req.headers['x-token'] || ''];
    if (!sess || Date.now() - sess.ts > 7*86400000) return res.status(401).json({ error: 'Sesi tidak valid.' });
    const user = db.users.find(u => u.id === sess.uid && u.status === 'aktif');
    if (!user) return res.status(401).json({ error: 'Akun tidak aktif.' });
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ error: 'Akses ditolak.' });
    req.user = user; req.db = db; next();
  };
}

// ── AUTH ─────────────────────────────────────────────────────────────────────
app.post('/api/login', (req, res) => {
  const db = readDB();
  const { username, password } = req.body;
  const user = db.users.find(u => (u.username===username||u.email===username) && u.password===h(password));
  if (!user) return res.status(401).json({ error: 'Username atau password salah.' });
  if (user.status !== 'aktif') return res.status(403).json({ error: 'Akun tidak aktif.' });
  const token = uid();
  // clean expired sessions
  db.sessions = Object.fromEntries(Object.entries(db.sessions).filter(([,v])=>Date.now()-v.ts<7*86400000));
  db.sessions[token] = { uid: user.id, ts: Date.now() };
  writeDB(db);
  const { password:_, ...safe } = user;
  res.json({ token, user: safe });
});

app.post('/api/register', (req, res) => {
  const db = readDB();
  const { username, password, nama, email, company } = req.body;
  if (!username||!password||!nama) return res.status(400).json({ error: 'Nama, username, password wajib.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password minimal 6 karakter.' });
  if (db.users.find(u=>u.username===username)) return res.status(400).json({ error: 'Username sudah digunakan.' });
  if (email && db.users.find(u=>u.email===email)) return res.status(400).json({ error: 'Email sudah terdaftar.' });
  const user = { id:'u'+uid(), username, password:h(password), nama, email:email||'', role:'client', company:company||'', status:'aktif', created:today() };
  db.users.push(user);
  const token = uid();
  db.sessions[token] = { uid: user.id, ts: Date.now() };
  writeDB(db);
  broadcast('users_changed', {});
  const { password:_, ...safe } = user;
  res.json({ token, user: safe });
});

app.post('/api/logout', auth(), (req, res) => {
  const db = req.db;
  delete db.sessions[req.headers['x-token']];
  writeDB(db); res.json({ ok:true });
});

app.get('/api/me', auth(), (req, res) => {
  const { password:_, ...safe } = req.user; res.json(safe);
});

// ── SETTINGS (public read, admin write) ──────────────────────────────────────
app.get('/api/settings', (req, res) => res.json(readDB().settings));

app.put('/api/settings', auth(['admin']), (req, res) => {
  const db = req.db;
  db.settings = { ...db.settings, ...req.body, updatedAt: new Date().toISOString() };
  writeDB(db);
  broadcast('settings', db.settings); // 🔴 Push to ALL clients instantly
  res.json(db.settings);
});

// ── GENERIC CRUD FACTORY ──────────────────────────────────────────────────────
function crud(resource, writableRoles = ['admin','operator'], adminOnlyDelete = false) {
  app.get(`/api/${resource}`, auth(), (req, res) => res.json(readDB()[resource]));

  app.post(`/api/${resource}`, auth(writableRoles), (req, res) => {
    const db = req.db;
    const item = { id: uid(), ...req.body, createdAt: new Date().toISOString() };
    db[resource].push(item);
    writeDB(db);
    broadcast(resource, db[resource]);
    res.json(item);
  });

  app.put(`/api/${resource}/:id`, auth(writableRoles), (req, res) => {
    const db = req.db;
    const i = db[resource].findIndex(x => x.id === req.params.id);
    if (i<0) return res.status(404).json({ error: 'Data tidak ditemukan.' });
    db[resource][i] = { ...db[resource][i], ...req.body, id: req.params.id, updatedAt: new Date().toISOString() };
    writeDB(db);
    broadcast(resource, db[resource]);
    res.json(db[resource][i]);
  });

  app.delete(`/api/${resource}/:id`, auth(adminOnlyDelete?['admin']:writableRoles), (req, res) => {
    const db = req.db;
    db[resource] = db[resource].filter(x => x.id !== req.params.id);
    writeDB(db);
    broadcast(resource, db[resource]);
    res.json({ ok:true });
  });
}

crud('pj');
crud('masuk');
crud('keluar');

// ── BARANG (stok adjustments via masuk/keluar) ────────────────────────────────
app.get('/api/barang', auth(), (req, res) => res.json(readDB().barang));

app.post('/api/barang', auth(['admin','operator']), (req, res) => {
  const db = req.db;
  const kode = req.body.kode || 'B'+Date.now().toString().slice(-6);
  if (db.barang.find(b=>b.kode===kode)) return res.status(400).json({ error: 'Kode barang sudah ada.' });
  const item = { id:kode, kode, ...req.body };
  db.barang.push(item);
  writeDB(db); broadcast('barang', db.barang);
  res.json(item);
});

app.put('/api/barang/:id', auth(['admin','operator']), (req, res) => {
  const db = req.db;
  const i = db.barang.findIndex(b=>b.id===req.params.id);
  if (i<0) return res.status(404).json({ error:'Barang tidak ditemukan.' });
  db.barang[i] = { ...db.barang[i], ...req.body, id:req.params.id };
  writeDB(db); broadcast('barang', db.barang);
  res.json(db.barang[i]);
});

app.delete('/api/barang/:id', auth(['admin']), (req, res) => {
  const db = req.db;
  db.barang = db.barang.filter(b=>b.id!==req.params.id);
  writeDB(db); broadcast('barang', db.barang);
  res.json({ ok:true });
});

// POST barang-masuk/keluar with stok update
app.post('/api/trx/masuk', auth(['admin','operator']), (req, res) => {
  const db = req.db;
  const { bid, qty } = req.body;
  const i = db.barang.findIndex(b=>b.id===bid);
  if (i<0) return res.status(400).json({ error:'Barang tidak ditemukan.' });
  const trx = { id:'TM'+uid(), ...req.body, qty:+qty };
  db.masuk.push(trx);
  db.barang[i].stok += +qty;
  writeDB(db);
  broadcast('masuk', db.masuk);
  broadcast('barang', db.barang);
  res.json({ trx, barang: db.barang[i] });
});

app.post('/api/trx/keluar', auth(['admin','operator']), (req, res) => {
  const db = req.db;
  const { bid, qty } = req.body;
  const i = db.barang.findIndex(b=>b.id===bid);
  if (i<0) return res.status(400).json({ error:'Barang tidak ditemukan.' });
  if (db.barang[i].stok < +qty) return res.status(400).json({ error:`Stok tidak cukup! Tersedia: ${db.barang[i].stok}` });
  const trx = { id:'TK'+uid(), ...req.body, qty:+qty };
  db.keluar.push(trx);
  db.barang[i].stok -= +qty;
  writeDB(db);
  broadcast('keluar', db.keluar);
  broadcast('barang', db.barang);
  res.json({ trx, barang: db.barang[i] });
});

// ── NOTA ──────────────────────────────────────────────────────────────────────
app.get('/api/nota', auth(), (req, res) => res.json(readDB().nota));
app.get('/api/nota/seq', auth(), (req, res) => res.json({ seq: readDB().notaSeq || 1 }));

app.post('/api/nota', auth(['admin','operator']), (req, res) => {
  const db = req.db;
  const d = req.body;
  // validate and update stok for each item
  for (const it of (d.items||[])) {
    const i = db.barang.findIndex(b=>b.id===it.bid);
    if (i<0) continue;
    if (d.tipe==='keluar') {
      if (db.barang[i].stok < +it.qty) return res.status(400).json({ error:`Stok ${db.barang[i].nama} tidak cukup! Tersedia: ${db.barang[i].stok}` });
      db.barang[i].stok -= +it.qty;
      db.keluar.push({ id:'TK'+uid(), tgl:d.tgl, ref:d.nomor, bid:it.bid, qty:+it.qty, trm:d.customer, pjNama:d.pjNama, ket:d.ket });
    } else {
      db.barang[i].stok += +it.qty;
      db.masuk.push({ id:'TM'+uid(), tgl:d.tgl, ref:d.nomor, bid:it.bid, qty:+it.qty, sup:d.customer, pjNama:d.pjNama, ket:d.ket });
    }
  }
  const nota = { id:'N'+uid(), ...d, createdAt:new Date().toISOString() };
  db.nota.push(nota);
  db.notaSeq = (db.notaSeq||1) + 1;
  writeDB(db);
  broadcast('nota', db.nota);
  broadcast('barang', db.barang);
  broadcast('masuk', db.masuk);
  broadcast('keluar', db.keluar);
  res.json(nota);
});

app.delete('/api/nota/:id', auth(['admin']), (req, res) => {
  const db = req.db;
  db.nota = db.nota.filter(n=>n.id!==req.params.id);
  writeDB(db); broadcast('nota', db.nota);
  res.json({ ok:true });
});

// ── USERS ─────────────────────────────────────────────────────────────────────
app.get('/api/users', auth(['admin']), (req, res) => {
  res.json(readDB().users.map(({password:_,...u})=>u));
});

app.post('/api/users', auth(['admin']), (req, res) => {
  const db = req.db;
  const { password, ...rest } = req.body;
  if (!password) return res.status(400).json({ error:'Password wajib.' });
  if (db.users.find(u=>u.username===rest.username)) return res.status(400).json({ error:'Username sudah ada.' });
  const user = { id:'u'+uid(), password:h(password), ...rest, created:today() };
  db.users.push(user);
  writeDB(db); broadcast('users_changed', {});
  const { password:_,...safe } = user; res.json(safe);
});

app.put('/api/users/:id', auth(['admin']), (req, res) => {
  const db = req.db;
  const i = db.users.findIndex(u=>u.id===req.params.id);
  if (i<0) return res.status(404).json({ error:'User tidak ditemukan.' });
  const { password, ...rest } = req.body;
  db.users[i] = { ...db.users[i], ...rest, id:req.params.id };
  if (password) db.users[i].password = h(password);
  writeDB(db); broadcast('users_changed', {});
  const { password:_,...safe } = db.users[i]; res.json(safe);
});

app.delete('/api/users/:id', auth(['admin']), (req, res) => {
  const db = req.db;
  if (db.users.find(u=>u.id===req.params.id)?.role==='admin' &&
      db.users.filter(u=>u.role==='admin').length<=1)
    return res.status(400).json({ error:'Tidak bisa hapus satu-satunya admin.' });
  db.users = db.users.filter(u=>u.id!==req.params.id);
  // remove their sessions
  db.sessions = Object.fromEntries(Object.entries(db.sessions).filter(([,v])=>v.uid!==req.params.id));
  writeDB(db); broadcast('users_changed', {});
  res.json({ ok:true });
});

// ── BACKUP ────────────────────────────────────────────────────────────────────
app.get('/api/backup', auth(['admin']), (req, res) => {
  const db = readDB();
  res.json({ ...db, sessions:{}, users: db.users.map(({password:_,...u})=>u) });
});

app.listen(PORT, () => {
  console.log(`\n🏭 WarehousePro Server\n   ➜ http://localhost:${PORT}\n   ➜ Data: ${DB_FILE}\n`);
});
