# 🏭 WarehousePro v2 — Multi-device Real-time

## Cara Deploy (pilih salah satu)

### ⚡ Opsi 1: Railway.app (PALING MUDAH — 5 menit)
1. Buat akun gratis di https://railway.app
2. Klik **"New Project" → "Deploy from GitHub"**
3. Upload folder ini ke GitHub terlebih dahulu, lalu connect
   - ATAU klik "Deploy from template" → pilih "Node.js"
4. Upload file-file ini, klik **Deploy**
5. Dapat URL seperti `https://warehousepro-xxx.railway.app`
6. Bagikan URL ke semua staff ✅

### 🚀 Opsi 2: Render.com (Gratis)
1. Buat akun di https://render.com
2. Klik **"New Web Service"**
3. Connect GitHub repo, atau upload manual
4. **Build Command:** `npm install`
5. **Start Command:** `npm start`
6. Dapat URL `https://warehousepro.onrender.com`
7. ⚠️ Free tier "sleep" setelah 15 menit tidak aktif

### 💻 Opsi 3: VPS / Server Lokal
```bash
npm install
node server.js
# Buka http://IP_SERVER:3000
```

### 🏠 Opsi 4: Jaringan Lokal (LAN/WiFi Kantor)
```bash
npm install
node server.js
# Staff akses via http://IP_KOMPUTER_KAMU:3000
# Cek IP: Windows → cmd → ipconfig
```

---

## Akun Demo
| Role | Username | Password |
|------|----------|----------|
| Admin | admin | admin123 |
| Operator | operator | op123 |
| Client | client | cl123 |

## Fitur
- ✅ Data terpusat di server (satu database untuk semua device)
- ✅ Real-time sync via SSE (perubahan langsung terlihat semua device)
- ✅ Logo & profil perusahaan tersimpan di server
- ✅ Login sistem dengan 3 role
- ✅ Nota 3 format (A4, Thermal, Dot Matrix) + PDF
- ✅ Laporan stok & penjualan + Export PDF
- ✅ Responsive mobile/tablet/desktop

## Struktur File
```
warehousepro-v2/
├── server.js          ← Backend API
├── package.json
├── data/
│   └── db.json        ← Database (auto-created)
└── public/
    └── index.html     ← Frontend
```
