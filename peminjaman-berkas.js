const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
// Railway otomatis menyediakan PORT dinamis untuk server kita
const PORT = process.env.PORT || 3000;

app.use(express.json());

// 1. DATABASE SETUP
// File database ditaruh di folder /tmp agar mendapatkan izin tulis (write access) penuh di Railway
const db = new sqlite3.Database('/tmp/peminjaman_berkas.db', (err) => {
    if (err) console.error('Gagal koneksi database:', err.message);
    console.log('Database SQLite berhasil dibuat di Railway.');
});

// MEMBUAT TABEL (Sudah termasuk kolom status dan tanggal pengembalian)
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS data_peminjaman (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nama TEXT NOT NULL,
        divisi TEXT NOT NULL,
        tanggal TEXT NOT NULL,
        keperluan TEXT NOT NULL,
        berkas TEXT NOT NULL,
        status TEXT DEFAULT 'Dipinjam',
        tgl_kembali TEXT DEFAULT '-'
    )`);
});

// 2. BACKEND API: Menyimpan data peminjaman baru yang diinput Admin
app.post('/api/pinjam', (req, res) => {
    const { nama, divisi, tanggal, keperluan, berkas } = req.body;
    const query = `INSERT INTO data_peminjaman (nama, divisi, tanggal, keperluan, berkas) VALUES (?, ?, ?, ?, ?)`;
    db.run(query, [nama, divisi, tanggal, keperluan, berkas], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, id: this.lastID });
    });
});

// 3. BACKEND API: Mengambil data berkas yang BELUM DIKEMBALIKAN (Outstanding)
app.get('/api/admin/list-aktif', (req, res) => {
    const query = `SELECT * FROM data_peminjaman WHERE status = 'Dipinjam' ORDER BY id DESC`;
    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 4. BACKEND API: Mengubah status berkas menjadi Telah Dikembalikan
app.post('/api/kembalikan/:id', (req, res) => {
    const { id } = req.params;
    const { tgl_kembali } = req.body;
    
    const query = `UPDATE data_peminjaman SET status = 'Dikembalikan', tgl_kembali = ? WHERE id = ?`;
    db.run(query, [tgl_kembali, id], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

// 5. FRONTEND TAMPILAN: Halaman Login, Dashboard Monitoring, dan Formulir Cetak BAST
app.get('/', (req, res) => {
    res.send(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Sistem Peminjaman Berkas ADK</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <style>
            /* Mengatur tampilan khusus saat dicetak/diprint ke kertas BAST */
            @media print {
                body { background: white; color: black; }
                .no-print { display: none !important; }
                .print-area { border: none; box-shadow: none; width: 100%; padding: 0; margin: 0; }
            }
        </style>
    </head>
    <body class="bg-gray-100 p-4 md:p-8">

        <div id="loginPage" class="max-w-md mx-auto mt-20 bg-white p-6 rounded-lg shadow-md no-print">
            <div class="text-center mb-6">
                <h2 class="text-2xl font-bold text-gray-800">LOGIN ADMIN ADK</h2>
                <p class="text-sm text-gray-500 mt-1">Sistem Pencatatan Internal Peminjaman Berkas</p>
            </div>
            <form id="formLogin" class="space-y-4">
                <div>
                    <label class="block text-sm font-semibold text-gray-700">Username</label>
                    <input type="text" id="username" required class="w-full p-2 border rounded mt-1 focus:outline-blue-500" placeholder="Masukkan username">
                </div>
                <div>
                    <label class="block text-sm font-semibold text-gray-700">Password</label>
                    <input type="password" id="password" required class="w-full p-2 border rounded mt-1 focus:outline-blue-500" placeholder="Masukkan password">
                </div>
                <button type="submit" class="w-full bg-blue-600 text-white p-2 rounded font-bold hover:bg-blue-700 transition">Masuk ke Sistem</button>
            </form>
        </div>


        <div id="dashboardArea" class="max-w-6xl mx-auto bg-white p-6 rounded-lg shadow-md no-print hidden">
            <div class="flex flex-col md:flex-row justify-between items-start md:items-center border-b pb-4 mb-6 gap-4">
                <div>
                    <h1 class="text-2xl font-bold text-gray-800">MONITORING BERKAS OUTSTANDING (BELUM KEMBALI)</h1>
                    <p class="text-sm text-gray-500">Pencatatan internal satu pintu oleh Petugas Administrasi Kredit</p>
                </div>
                <div class="flex gap-2">
                    <button onclick="bukaForm()" class="bg-blue-600 text-white px-4 py-2 rounded font-bold hover:bg-blue-700 transition">+ Input Peminjaman Baru</button>
                    <button onclick="loadData()" class="bg-gray-200 text-gray-700 px-3 py-2 rounded font-semibold hover:bg-gray-300 transition">Refresh</button>
                    <button onclick="logoutSistem()" class="bg-red-600 text-white px-4 py-2 rounded font-bold hover:bg-red-700 transition">➔ Keluar Akun</button>
                </div>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full table-auto border-collapse text-left text-sm">
                    <thead>
                        <tr class="bg-gray-100 text-gray-700 uppercase text-xs border-b">
                            <th class="p-3 border">ID</th>
                            <th class="p-3 border">Tanggal Pinjam</th>
                            <th class="p-3 border">Nama Peminjam</th>
                            <th class="p-3 border">Divisi</th>
                            <th class="p-3 border">Berkas yang Dipinjam</th>
                            <th class="p-3 border text-center">Aksi</th>
                        </tr>
                    </thead>
                    <tbody id="tabelBody" class="text-gray-600">
                        <tr>
                            <td colspan="6" class="p-4 text-center text-gray-400">Memuat data...</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>


        <div id="formArea" class="max-w-xl mx-auto bg-white p-6 rounded-lg shadow-md hidden print:block relative">
            
            <button type="button" onclick="tutupForm()" class="absolute top-4 right-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-3 py-1 rounded-full no-print transition text-sm">
                ✕ Kembali
            </button>

            <div class="text-center border-b-2 border-black pb-4 mb-6">
                <h1 class="text-xl font-bold uppercase">TANDA TERIMA PEMINJAMAN BERKAS</h1>
                <p class="text-xs text-gray-500 print:hidden">Administrasi Kredit (ADK)</p>
            </div>

            <form id="formPeminjaman" class="space-y-4">
                <div class="no-print">
                    <label class="block text-sm font-semibold">Nama Pegawai (Peminjam)</label>
                    <input type="text" id="nama" required class="w-full p-2 border rounded mt-1 focus:outline-blue-500">
                </div>
                <div class="no-print">
                    <label class="block text-sm font-semibold">Divisi / Unit Kerja</label>
                    <select id="divisi" required class="w-full p-2 border rounded mt-1 focus:outline-blue-500">
                        <option value="">-- Pilih Divisi --</option>
                        <option value="Bisnis Komersial">Bisnis Komersial</option>
                        <option value="Legal & Law">Legal & Law</option>
                        <option value="Remedial / Recovery">Remedial / Recovery</option>
                        <option value="Audit Internal">Audit Internal</option>
                        <option value="Operasional">Operasional</option>
                    </select>
                </div>
                <div class="no-print">
                    <label class="block text-sm font-semibold">Tanggal Peminjaman</label>
                    <input type="date" id="tanggal" required class="w-full p-2 border rounded mt-1 focus:outline-blue-500">
                </div>
                <div class="no-print">
                    <label class="block text-sm font-semibold">Keperluan Peminjaman</label>
                    <input type="text" id="keperluan" required placeholder="Contoh: Dokumen Review Kredit" class="w-full p-2 border rounded mt-1 focus:outline-blue-500">
                </div>
                <div class="no-print">
                    <label class="block text-sm font-semibold">Berkas yang Dipinjam</label>
                    <textarea id="berkas" required rows="3" placeholder="Tulis rincian berkas..." class="w-full p-2 border rounded mt-1 focus:outline-blue-500"></textarea>
                </div>

                <div class="hidden print:block space-y-3 text-sm">
                    <p><strong>Nama Peminjam :</strong> <span id="pNama"></span></p>
                    <p><strong>Divisi / Bagian :</strong> <span id="pDivisi"></span></p>
                    <p><strong>Tanggal Pinjam :</strong> <span id="pTanggal"></span></p>
                    <p><strong>Keperluan :</strong> <span id="pKeperluan"></span></p>
                    <div class="border-t pt-2 mt-2">
                        <p><strong>Daftar Berkas :</strong></p>
                        <p class="whitespace-pre-line mt-1 bg-gray-50 p-2 rounded" id="pBerkas"></p>
                    </div>
                </div>

                <div class="flex gap-2 pt-4 border-t no-print justify-end">
                    <button type="button" onclick="tutupForm()" class="bg-gray-300 text-gray-700 px-4 py-2 rounded font-semibold hover:bg-gray-400">Batal</button>
                    <button type="submit" class="bg-blue-600 text-white px-6 py-2 rounded font-bold hover:bg-blue-700">Simpan & Cetak BAST</button>
                </div>
            </form>

            <div class="mt-12 grid grid-cols-2 text-center gap-4 text-sm hidden print:grid">
                <div>
                    <p>Yang Meminjam,</p>
                    <div class="h-20"></div>
                    <p class="font-bold underline" id="txtNama">...........................</p>
                    <p id="txtDivisi" class="text-xs text-gray-500"></p>
                </div>
                <div>
                    <p>Petugas ADK,</p>
                    <div class="h-20"></div>
                    <p class="font-bold underline">...........................</p>
                    <p class="text-xs text-gray-500">Bagian ADK</p>
                </div>
            </div>
        </div>

        <script>
            // DATA LOGIN DEFAULT ADMIN (Bisa diganti sesuai keinginan kantor)
            const USER_ADMIN = "admin";
            const PASS_ADMIN = "admin123";

            // LOGIKA VALIDASI LOGIN
            document.getElementById('formLogin').addEventListener('submit', function(e) {
                e.preventDefault();
                const user = document.getElementById('username').value;
                const pass = document.getElementById('password').value;

                if (user === USER_ADMIN && pass === PASS_ADMIN) {
                    sessionStorage.setItem("isLoggedIn", "true");
                    cekStatusLogin();
                } else {
                    alert("Username atau Password Salah!");
                }
            });

            // LOGIKA CHECK STATUS LOGIN
            function cekStatusLogin() {
                if (sessionStorage.getItem("isLoggedIn") === "true") {
                    document.getElementById('loginPage').classList.add('hidden');
                    document.getElementById('dashboardArea').classList.remove('hidden');
                    loadData();
                } else {
                    document.getElementById('loginPage').classList.remove('hidden');
                    document.getElementById('dashboardArea').classList.add('hidden');
                    document.getElementById('formArea').classList.add('hidden');
                }
            }

            // FUNGSI LOGOUT (KELUAR SELESAI PEKERJAAN)
            function logoutSistem() {
                if (confirm("Apakah Anda yakin ingin keluar dan mengunci sistem?")) {
                    sessionStorage.removeItem("isLoggedIn");
                    document.getElementById('formLogin').reset();
                    cekStatusLogin();
                }
            }

            // Fungsi mengambil data berkas aktif (Hanya yang statusnya 'Dipinjam')
            async function loadData() {
                try {
                    const response = await fetch('/api/admin/list-aktif');
                    const data = await response.json();
                    const tbody = document.getElementById('tabelBody');
                    tbody.innerHTML = '';

                    if(data.length === 0) {
                        tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-green-600 font-medium">Semua berkas aman di dalam vault. Tidak ada berkas yang dipinjam.</td></tr>';
                        return;
                    }

                    data.forEach(row => {
                        const tr = document.createElement('tr');
                        tr.className = "hover:bg-gray-50 border-b text-gray-700 align-top";
                        tr.innerHTML = \`
                            <td class="p-3 border font-semibold text-gray-900">\${row.id}</td>
                            <td class="p-3 border whitespace-nowrap">\${row.tanggal}</td>
                            <td class="p-3 border font-medium text-gray-900">\${row.nama}</td>
                            <td class="p-3 border">\${row.divisi}</td>
                            <td class="p-3 border whitespace-pre-line">\${row.berkas}</td>
                            <td class="p-3 border text-center whitespace-nowrap">
                                <button onclick="prosesKembali(\${row.id}, '\${row.nama}')" class="bg-green-600 text-white px-3 py-1 rounded text-xs font-bold hover:bg-green-700 transition">
                                    ✓ Sudah Kembali
                                </button>
                            </td>
                        \`;
                        tbody.appendChild(tr);
                    });
                } catch (error) {
                    console.error(error);
                }
            }

            // Fungsi memproses berkas yang dikembalikan
            async function prosesKembali(id, nama) {
                const tglHariIni = new Date().toISOString().split('T')[0];
                const konfirmasi = confirm("Konfirmasi pengembalian berkas oleh " + nama + " pada tanggal " + tglHariIni + "?");
                
                if (konfirmasi) {
                    try {
                        const response = await fetch('/api/kembalikan/' + id, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ tgl_kembali: tglHariIni })
                        });

                        if (response.ok) {
                            alert('Status diperbarui. Berkas telah kembali!');
                            loadData(); // Segarkan tabel agar baris tersebut hilang dari dashboard
                        } else {
                            alert('Gagal memperbarui status.');
                        }
                    } catch (error) {
                        alert('Gangguan koneksi.');
                    }
                }
            }

            function bukaForm() {
                document.getElementById('dashboardArea').classList.add('hidden');
                document.getElementById('formArea').classList.remove('hidden');
                document.getElementById('formPeminjaman').reset();
                document.getElementById('tanggal').valueAsDate = new Date();
            }

            function tutupForm() {
                document.getElementById('dashboardArea').classList.remove('hidden');
                document.getElementById('formArea').classList.add('hidden');
                loadData();
            }

            // Simpan data peminjaman baru
            document.getElementById('formPeminjaman').addEventListener('submit', async (e) => {
                e.preventDefault();
                const namaValue = document.getElementById('nama').value;
                const divisiValue = document.getElementById('divisi').value;
                const tanggalValue = document.getElementById('tanggal').value;
                const keperluanValue = document.getElementById('keperluan').value;
                const berkasValue = document.getElementById('berkas').value;

                const data = { nama: namaValue, divisi: divisiValue, tanggal: tanggalValue, keperluan: keperluanValue, berkas: berkasValue };

                try {
                    const response = await fetch('/api/pinjam', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(data)
                    });

                    if (response.ok) {
                        document.getElementById('pNama').innerText = namaValue;
                        document.getElementById('pDivisi').innerText = divisiValue;
                        document.getElementById('pTanggal').innerText = tanggalValue;
                        document.getElementById('pKeperluan').innerText = keperluanValue;
                        document.getElementById('pBerkas').innerText = berkasValue;

                        document.getElementById('txtNama').innerText = namaValue;
                        document.getElementById('txtDivisi').innerText = "Divisi: " + divisiValue;
                        
                        window.print(); // Picu dialog print komputer
                        tutupForm();
                    } else {
                        alert('Gagal menyimpan data.');
                    }
                } catch (error) {
                    alert('Gangguan koneksi ke server.');
                }
            });

            // Cek status login saat halaman pertama kali dibuka
            cekStatusLogin();
        </script>
    </body>
    </html>
    `);
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aplikasi berjalan di port ${PORT}`);
});