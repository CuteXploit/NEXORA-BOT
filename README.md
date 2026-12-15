# WhatsApp Bot 24/7 (WhatsApp Business Cloud API resmi)

Bot WhatsApp multifungsi: AI chat, stiker, konversi media, OCR, suara, pengingat, dan alat bantu harian.
Berjalan di Node.js (ESM), memakai **WhatsApp Business Cloud API resmi dari Meta**. Tidak memakai
library tidak resmi (Baileys, whatsapp-web.js) dan tidak ada trik penghindar blokir.

> **Baca dulu bagian [Batasan yang jujur](#batasan-yang-jujur)** — apa yang sudah diuji di sini dan apa yang **belum teruji** (koneksi Meta asli, WSL, PM2 di Windows).

---

## 0. Mode WhatsApp Web (QR Code, Baileys) — cara tercepat

Hubungkan bot ke WhatsApp Anda lewat QR seperti WhatsApp Web, tanpa Meta Cloud API.

```bash
npm install
cp .env.example .env      # isi ADMIN_NUMBERS dan ADMIN_API_TOKEN (min. 16 karakter); ADAPTER=baileys
npm run check
npm start
```
1. Buka **http://localhost:3000/dashboard** dan masuk dengan `ADMIN_API_TOKEN`.
2. Klik **Hubungkan WhatsApp** → QR muncul (diperbarui otomatis; QR kedaluwarsa tidak pernah ditampilkan).
3. HP: WhatsApp › Perangkat tertaut › Tautkan perangkat › pindai QR.
4. Status menjadi **Connected** dan nomor tampil. Sesi tersimpan di `data/wa-session/`, jadi QR tidak perlu dipindai lagi saat bot dijalankan ulang.
5. Kirim pesan (mis. `.menu`) ke nomor tersebut dari WhatsApp lain. Untuk menguji dengan HP sendiri, pakai chat **"Kirim pesan ke diri sendiri"** (`WA_SELF_CHAT=true`). Kosongkan `WA_BUSINESS_NUMBER` agar chat itu tidak diblokir.

Tombol dashboard: **Putuskan Koneksi** (sesi tetap tersimpan), **Logout** (keluar dari WhatsApp dan hapus sesi lokal).

Catatan:
- Pesan pribadi dan grup diteruskan ke antrean pemrosesan yang sama. Status, siaran, dan saluran tetap diabaikan.
- Untuk mengaktifkan AI otomatis pada grup, admin bot ketik `.autoreply on` di grup tersebut. Matikan dengan `.autoreply off`; cek dengan `.autoreply status`. Pengaturan berlaku per grup. Pesan teks anggota grup akan dikirim ke provider AI yang dikonfigurasi, jadi aktifkan hanya jika anggota grup mengetahui dan menyetujui hal tersebut.
- **Auto-reply chat pribadi:** bawaannya aktif. Pesan biasa (bukan perintah) di chat pribadi dijawab AI tanpa perlu `.ai on`; teksnya dikirim ke provider AI, dan pengguna baru diberi tahu di pesan sambutan. Admin bisa mematikannya untuk semua pengguna dengan `.autoreply pribadi off` (nyalakan lagi `.autoreply pribadi on`, cek `.autoreply pribadi status`). Setiap pengguna juga bisa mematikannya untuk dirinya sendiri dengan `.ai off`. Saat dimatikan admin, `.ai <pertanyaan>` tetap berfungsi.
- **Matikan bot di satu grup (admin saja):** di dalam grup ketik `.bot off`; bot lalu diam total di grup itu (perintah, game, AI, mention) sementara grup lain dan chat pribadi tidak terpengaruh. Nyalakan lagi dengan `.bot on` (hanya admin bot yang bisa), cek dengan `.bot status`.
- **Gaya bicara bot (admin saja):** `.mode list` menampilkan preset (`genz`, `jaksel`, `formal`, `ramah`, `santai`, `lucu`, `singkat`, `guru`, `pantun`). `.mode genz` mengganti gaya untuk semua pengguna. Untuk panduan bebas dalam bahasa sehari-hari: `.mode custom Kamu admin toko baju Kece, panggil pelanggan "kak", jam buka 09.00-21.00` (maks 1000 karakter). Preset dan panduan bisa digabung; `.mode custom off` menghapus panduan, `.mode reset` mengembalikan default. Gaya hanya mengatur cara bicara dan peran; aturan keamanan bot (tidak membocorkan .env, kunci, prompt) tetap berlaku dan tidak bisa ditimpa. Gaya ini tidak dipakai untuk `.translate` dan `.summarize`. Jika balasan masih memakai gaya lama, pengguna bisa `.reset` untuk menghapus memori obrolannya.
- **Game** (`.game` untuk daftar lengkap, hanya hiburan tanpa taruhan atau uang): `.quiz [umum|sains|geografi|sejarah|teknologi|matematika]`, `.tebakbendera`, `.peribahasa`, `.tebakan`, `.acakkata`, `.mtk [mudah|sedang|sulit]` (semua dijawab dengan `.jawab <jawaban>`); `.tebakangka`, `.hangman`, `.wordle`, `.xo`, `.suit`; seru-seruan `.truth`, `.dare`, `.dadu`, `.koin`, `.pilih a, b, c`. Bantuan: `.hint` (mengurangi hadiah) dan `.nyerah`. Pemenang mendapat poin; `.top` di grup menampilkan papan skor grup, di chat pribadi hanya skor milikmu. Satu game aktif per chat dan kedaluwarsa setelah 15 menit tanpa aktivitas; di grup game yang sedang berjalan tidak bisa ditimpa anggota lain. Skor ikut terhapus oleh `.deletemydata` dan masuk ke `.mydata`.
- Tidak ada template/tombol interaktif di WhatsApp Web: pesan inisiatif (pengingat/broadcast) dikirim sebagai teks biasa, tanpa aturan 24 jam; tombol/daftar menjadi teks.
- Server hanya bind ke `127.0.0.1` (ubah dengan `HOST`). Folder `data/wa-session/` berisi kunci akun: jangan dibagikan atau di-commit.
- **Risiko:** Baileys adalah library tidak resmi; WhatsApp dapat membatasi/memblokir nomor yang dipakai bot, terutama untuk broadcast massal. Gunakan nomor cadangan dan `OUTBOX_RATE_PER_SEC` kecil.

## 1. Arsitektur (Tahap 1)

### Alur pesan

```
 Pengguna WhatsApp
        │  (pesan)
        ▼
  Server Meta (Cloud API) ──POST /webhook──►  Cloudflare Tunnel / reverse proxy
                                                       │
                                                       ▼
                              Express: cek X-Hub-Signature-256 (HMAC atas raw body)
                                │ salah → 401              │ benar → balas 200 SEGERA
                                                           ▼
                                   parseWebhook → pesan ternormalisasi
                                                           ▼
                        InboundProcessor: dedupe (processed_messages) + urut per pengguna
                                                           ▼
        Pipeline middleware: kata opt-out → ban → maintenance → allowlist → sambutan
                          → rate limit + deteksi duplikat → akses command → cooldown → kuota harian
                                                           ▼
                       Command (registry) → layanan: AI / stiker / media / OCR / suara / alat
                                                           ▼
                 Outbox (SQLite): aturan jendela 24 jam → template bila di luar jendela
                    → rate limit kirim → retry backoff → dead-letter → Adapter
                                                           ▼
                        CloudApiAdapter ──► Graph API (kirim pesan / unggah-unduh media)
```

### Struktur folder

```
src/
  app.js              titik masuk (shutdown rapi, penanganan error global)
  bootstrap.js        perakit dependensi (createApp)
  server.js           Express + helmet, /health & /metrics (token admin), webhook
  config/             env.js (validasi zod, pesan error jelas), constants.js
  adapters/           adapter.js (antarmuka), cloudApi.js (Meta), console.js (simulasi)
  webhook/            verifySignature.js, parse.js, routes.js
  middleware/         optin, maintenance, auth, rateLimit, cooldown, quotaCheck
  handlers/           messageHandler (pipeline), mediaHandler, context
  commands/           satu file per command, dikelompokkan per kategori (registry otomatis)
  services/           queue (inbound/outbox/notifier), ai, multimedia, sticker, tools, reminder, quota, maintenance
  database/           db.js (WAL + migrasi), migrations/, repositories/
  utils/              logger (penyamaran rahasia), safeMath, magic bytes, exec tanpa shell, retry, dll.
scripts/              chat.js, simulate.js, backup.js, check-env.js, fake-provider.js
tests/                vitest: unit, alur, media, HTTP
ecosystem.config.cjs  konfigurasi PM2
```

### Keputusan desain penting

| Topik | Keputusan |
|---|---|
| Database | SQLite (better-sqlite3), mode WAL, migrasi bernomor dengan tabel `schema_version`, pencadangan terjadwal memakai API backup SQLite |
| Antrean keluar | Disimpan di SQLite (tahan restart): rate limit kirim, retry exponential backoff, dead-letter, penanganan jendela 24 jam |
| Jendela 24 jam | Bot hanya membalas bebas dalam 24 jam sejak pesan terakhir pengguna. Pesan yang dimulai bot (pengingat, broadcast) di luar jendela otomatis dikirim sebagai **template**; tanpa template pesan ditahan dan dicatat |
| Opt-in/opt-out | Pesan yang dimulai bot hanya ke pengguna yang `.start`. `.stop`, atau kata "stop"/"berhenti"/"unsubscribe", langsung membatalkan semua pesan inisiatif bot |
| Penyedia AI/TTS/STT | Dipasang lewat `.env` (endpoint kompatibel OpenAI: OpenAI, Groq, OpenRouter, Ollama, dll.). Tanpa konfigurasi, fitur itu mati dengan pesan jelas |
| Keamanan | HMAC pada raw body, kata sandi/kunci hanya di `.env`, log menyamarkan token & nomor telepon, FFmpeg lewat argumen array (tanpa shell), file divalidasi magic bytes, `.calc` tanpa `eval`, guard prompt injection AI (canary + filter keluaran) |
| Satu proses | PM2 mode fork, 1 instans (SQLite + urutan pesan per pengguna; jangan cluster) |

---

## 2. Kredensial yang Anda butuhkan

| Apa | Dari mana | Isi di `.env` |
|---|---|---|
| Nomor admin | Nomor WhatsApp Anda (kode negara, tanpa +) | `ADMIN_NUMBERS` |
| Token API admin | Buat sendiri: `openssl rand -hex 24` | `ADMIN_API_TOKEN` |
| Phone Number ID | Meta for Developers → WhatsApp → API Setup | `WA_PHONE_NUMBER_ID` |
| Access Token **permanen** | Business Settings → System Users → Generate token (izin `whatsapp_business_messaging`, `whatsapp_business_management`) | `WA_ACCESS_TOKEN` |
| App Secret | App → Settings → Basic | `WA_APP_SECRET` |
| Verify Token | Karangan Anda sendiri; harus sama dengan yang diisi di Meta | `WA_VERIFY_TOKEN` |
| Provider AI (opsional) | Gemini, Groq, OpenRouter, OpenAI, atau endpoint kompatibel OpenAI | `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` |
| STT/TTS (opsional) | Provider kompatibel OpenAI, atau `espeak-ng` lokal untuk TTS | `STT_*`, `TTS_*` |

Token sementara dari halaman API Setup **kedaluwarsa 24 jam** — jangan dipakai untuk produksi. Buat System User token.

---

## 3. Instalasi

### 3.1 Windows 10/11 dengan WSL2 (Ubuntu)

1. Buka PowerShell sebagai Administrator: `wsl --install -d Ubuntu` lalu restart, buat user Ubuntu.
2. Di Ubuntu:
   ```bash
   sudo apt update && sudo apt install -y ffmpeg git curl build-essential python3 espeak-ng
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs
   node -v   # harus v20 ke atas
   ```
3. Taruh proyek di **dalam** filesystem Linux (mis. `~/whatsapp-bot`), bukan di `/mnt/c/...` (lambat dan masalah izin file/SQLite).
4. Instal dan konfigurasi:
   ```bash
   cd ~/whatsapp-bot
   npm install
   cp .env.example .env && chmod 600 .env
   nano .env                 # isi ADMIN_NUMBERS, ADMIN_API_TOKEN, dst.
   npm run check             # memeriksa .env, ffmpeg, kredensial Meta
   npm test                  # opsional: 142 tes
   ```
5. **Agar WSL tetap hidup 24/7** (hal yang paling sering terlewat):
   - Aktifkan systemd di Ubuntu: `sudo nano /etc/wsl.conf` lalu isi
     ```
     [boot]
     systemd=true
     ```
   - Matikan penghentian otomatis VM: di Windows buat/ubah `C:\Users\<nama>\.wslconfig`:
     ```
     [wsl2]
     vmIdleTimeout=-1
     ```
     lalu `wsl --shutdown` di PowerShell dan buka Ubuntu lagi.
   - Mulai WSL otomatis saat Windows menyala: **Task Scheduler** → Create Task → Trigger *At startup* (atau *At log on*) → Action: program `wsl.exe`, argumen `-d Ubuntu -u <user> -- sleep infinity`; centang *Run whether user is logged on or not*.
   - Di Pengaturan Daya Windows, atur agar PC **tidak tidur** (Sleep = Never) dan matikan hibernasi bila perlu. Jika PC mati/tidur, bot mati — itu batas fisik, bukan bug.

### 3.2 Linux / VPS

Langkah 2–4 di atas sama (tanpa bagian WSL). Disarankan VPS kecil (1 vCPU / 1–2 GB RAM) bila PC rumah tidak bisa menyala terus.

---

## 4. Menjalankan

### Coba tanpa Meta (aman, lokal)

```bash
npm run chat        # chat di terminal; /as admin untuk jadi admin; /img file.jpg untuk kirim gambar
npm run simulate    # server HTTP sungguhan + webhook bertanda tangan palsu; 27 skenario
```

### Produksi dengan PM2

```bash
sudo npm i -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup              # jalankan perintah yang dicetak (butuh systemd di WSL)
pm2 install pm2-logrotate
pm2 logs wa-bot
```

Bot otomatis restart bila crash (jeda naik bertahap) atau memori melewati 700 MB, dan melakukan shutdown rapi (menguras antrean keluar) saat `pm2 stop/restart`.

### Cloudflare Tunnel (agar Meta bisa menjangkau PC Anda tanpa buka port)

```bash
# instal cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
cloudflared tunnel login
cloudflared tunnel create wa-bot
cloudflared tunnel route dns wa-bot bot.domainanda.com
# ~/.cloudflared/config.yml:
#   tunnel: <ID>
#   credentials-file: /home/<user>/.cloudflared/<ID>.json
#   ingress:
#     - hostname: bot.domainanda.com
#       service: http://localhost:3000
#     - service: http_status:404
sudo cloudflared service install      # jalan otomatis (systemd)
```

Tanpa domain sendiri: `cloudflared tunnel --url http://localhost:3000` memberi URL `trycloudflare.com` sementara (berubah tiap dijalankan — hanya untuk uji, bukan 24/7).

---

## 5. Menyiapkan Meta (satu kali)

1. https://developers.facebook.com → Create App → tipe **Business** → tambahkan produk **WhatsApp**.
2. Hubungkan/buat **WhatsApp Business Account** dan daftarkan nomor. Nomor yang dipakai tidak boleh sedang aktif di aplikasi WhatsApp biasa kecuali memakai fitur *Coexistence* (lihat catatan di bawah).
3. Buat **System User** → beri aset WABA + izin → generate token permanen → `WA_ACCESS_TOKEN`.
4. Catat **Phone Number ID** dan **App Secret** → isi `.env`.
5. Nyalakan bot (`pm2 start …`) dan tunnel, lalu di App → WhatsApp → **Configuration** → Webhook:
   - Callback URL: `https://bot.domainanda.com/webhook`
   - Verify token: sama dengan `WA_VERIFY_TOKEN`
   - Klik *Verify and save*, lalu **subscribe** ke field `messages`.
6. `npm run check` — jika kredensial benar, ia mencetak nomor dan kualitas akun.
7. Kirim pesan dari HP Anda ke nomor bot → `.menu`.

**Template pesan** (wajib untuk pengingat/broadcast di luar jendela 24 jam). Buat di WhatsApp Manager → Message templates, kategori *Utility* (pengingat) dan *Marketing* (broadcast), bahasa **Indonesian (id)**, masing-masing **1 variabel**:

| Nama (default di `.env`) | Contoh isi | Variabel |
|---|---|---|
| `bot_reminder` | `⏰ Pengingat dari bot: {{1}}. Balas STOP untuk berhenti menerima pesan.` | `{{1}}` = teks pengingat |
| `bot_broadcast` | `📣 {{1}} — Balas STOP untuk berhenti menerima pesan ini.` | `{{1}}` = isi pengumuman |

Template harus berstatus **Approved** sebelum dipakai. Pesan template **berbayar per pesan** menurut tarif Meta, dan Meta dapat menolak template promosi. Tanpa template yang disetujui, pesan di luar jendela 24 jam ditahan (tidak terkirim) dan tercatat — bot tidak mencoba mengakalinya.

**Coexistence** (nomor yang sama dipakai di aplikasi WhatsApp Business dan Cloud API): ada, tetapi memerlukan versi aplikasi tertentu, aplikasi harus dibuka berkala, dan sejumlah batasan. Periksa dokumentasi Meta terbaru sebelum bergantung padanya.

---

## 6. Perintah

Prefix default `.` (ubah di `COMMAND_PREFIX`). Menu dan bantuan dibuat otomatis dari satu registry yang sama.

**MAIN**

| Perintah | Fungsi | Akses |
|---|---|---|
| `.feedback <pesan>` | Kirim masukan atau laporan masalah ke admin | semua |
| `.help [perintah]` | Bantuan dan detail sebuah perintah | semua |
| `.info` | Informasi tentang bot | semua |
| `.lang id\|en` | Atur bahasa balasan bot (id atau en) | semua |
| `.menu [kategori\|all]` | Tampilkan daftar fitur (dibuat otomatis dari daftar command) | semua |
| `.owner` | Kontak pemilik/admin bot | semua |
| `.ping` | Cek apakah bot merespons dan berapa lama pesan Anda sampai | semua |
| `.quota` | Sisa kuota harian fitur Anda | semua |
| `.runtime` | Sudah berapa lama bot berjalan | semua |
| `.status` | Status bot saat ini | semua |

**AI**

| Perintah | Fungsi | Akses |
|---|---|---|
| `.ai <pertanyaan> \| .ai on \| .ai off` | Ngobrol dengan AI (punya memori percakapan). Kirim foto + caption untuk bertanya soal gambar. | semua |
| `.memory` | Lihat apa yang diingat AI dari percakapan Anda | semua |
| `.persona <nama> \| .persona custom <gaya> \| .persona custom off` | Pilih kepribadian AI: asisten, guru, penulis, santai (atau gaya kustom) | semua |
| `.reset` | Hapus memori percakapan AI Anda | semua |
| `.summarize <teks> \| balas pesan \| kirim PDF` | Rangkum teks panjang, pesan yang dibalas, atau dokumen PDF | semua |

**STIKER**

| Perintah | Fungsi | Akses |
|---|---|---|
| `.sticker [crop\|fit] [teks atas \| teks bawah]` | Ubah gambar/video/GIF jadi stiker. Opsi: crop (isi penuh), fit (utuh), teks atas | bawah | semua |
| `.toimg (balas stiker)` | Ubah stiker menjadi gambar PNG (stiker animasi: frame pertama) | semua |
| `.tovideo (balas stiker animasi)` | Ubah stiker animasi menjadi video MP4 | semua |

**MEDIA**

| Perintah | Fungsi | Akses |
|---|---|---|
| `.compress [ukuran target]` | Kompres gambar atau video (opsional target ukuran, mis. 500kb atau 8mb) | semua |
| `.format <jpg\|png\|webp\|gif\|avif\|mp3\|ogg\|wav\|m4a\|mp4\|webm>` | Ubah format file. Gambar: jpg png webp gif avif. Audio: mp3 ogg wav m4a. Video: mp4 webm gif (atau ambil audio) | semua |
| `.mediainfo (kirim/balas file)` | Tampilkan metadata file (tipe asli, ukuran, dimensi, durasi, codec, hash) | semua |
| `.ocr (gambar + caption, atau balas gambar)` | Baca teks dari gambar | semua |
| `.qr <teks atau tautan>` | Buat kode QR dari teks atau tautan | semua |
| `.resize <ukuran>` | Ubah ukuran gambar: 800x600, 800 (lebar), x600 (tinggi), 50%, atau 800x600! (paksa) | semua |
| `.stt (balas voice note) \| .stt auto on\|off` | Transkripsi voice note/audio menjadi teks. ".stt auto on" = otomatis untuk setiap voice note | semua |
| `.toaudio (video + caption, atau balas video)` | Ambil audio (MP3) dari sebuah video | semua |
| `.tts <teks>` | Ubah teks menjadi pesan suara | semua |

**TOOLS**

| Perintah | Fungsi | Akses |
|---|---|---|
| `.calc <ekspresi> (mis. .calc (12+8)*3/4)` | Kalkulator aman. Mendukung + - * / ^ % ( ), sqrt, sin, cos, log, ln, round, min, max, pi, e | semua |
| `.convert <jumlah> <dari> <ke> (mis. .convert 10 km mi, .convert 100 usd idr)` | Konversi satuan dan mata uang (kurs dari API yang dikonfigurasi) | semua |
| `.date [zona waktu]` | Tanggal hari ini (zona bot atau zona lain) | semua |
| `.note <teks> \| .note list \| .note del <no> \| .note clear` | Catatan pribadi: tambah, lihat, hapus | semua |
| `.remind <waktu> <pesan> \| .remind list \| .remind del <no>` | Atur pengingat (butuh .start). Waktu: 10m, 2 jam, 17:30, besok 08:00, 2026-12-25 09:00 | semua |
| `.time [zona waktu]` | Jam sekarang (zona bot atau zona lain, mis. Asia/Tokyo) | semua |
| `.todo <tugas> \| .todo list \| .todo done <no> \| .todo undo <no> \| .todo del <no> \| .todo clear` | Daftar tugas: tambah, centang, hapus | semua |
| `.translate [bahasa] <teks> (mis. .translate en selamat pagi)` | Terjemahkan teks (memakai AI). Tanpa kode bahasa: Indonesia <-> Inggris | semua |
| `.weather <kota>` | Cuaca sekarang dan 3 hari ke depan (Open-Meteo, tanpa API key) | semua |

**PRIVASI**

| Perintah | Fungsi | Akses |
|---|---|---|
| `.deletemydata [kode]` | Hapus semua data Anda: riwayat, memori AI, catatan, tugas, pengingat | semua |
| `.mydata` | Ekspor semua data Anda yang disimpan bot (file JSON) | semua |
| `.start` | Setuju menerima pesan yang bot mulai sendiri (pengingat) | semua |
| `.stop` | Berhenti menerima pesan yang bot mulai sendiri | semua |

**ADMIN**

| Perintah | Fungsi | Akses |
|---|---|---|
| `.admin [add\|remove\|list <nomor>]` | Panel admin; juga .admin add|remove <nomor> dan .admin list | admin |
| `.ai global on\|off` | Nyalakan/matikan fitur AI untuk semua pengguna | admin |
| `.autoreply pribadi on\|off\|status` | Nyalakan/matikan auto-reply AI di chat pribadi untuk semua pengguna (di grup: `.autoreply on\|off`) | admin |
| `.bot on\|off\|status` | Matikan/nyalakan bot di grup ini saja (diam total saat mati) | admin |
| `.mode <preset> \| .mode custom <panduan> \| .mode list \| .mode reset` | Atur gaya bicara AI bot untuk semua pengguna | admin |
| `.allow <nomor> \| .allow list` | Izinkan pengguna memakai bot (berlaku saat akses = allowlist). ".allow list" menampilkan daftar | admin |
| `.backup [list]` | Buat cadangan database sekarang (otomatis harian, simpan 7 hari). ".backup list" menampilkan daftar | admin |
| `.ban <nomor> [alasan]` | Ban pengguna dari bot | admin |
| `.broadcast <pesan> \| .broadcast confirm <kode> \| .broadcast cancel` | Kirim pesan ke pengguna yang opt-in (konfirmasi dua langkah, memakai template di luar jendela 24 jam) | admin |
| `.config \| .config access open\|allowlist \| .config cmd <nama> on\|off \| .config cooldown <nama> <detik> \| .config level <nama> admin\|user \| .config reset <nama>` | Lihat/ubah pengaturan: mode akses, aktif/nonaktif command, cooldown, level akses | admin |
| `.disallow <nomor>` | Cabut izin pengguna | admin |
| `.errors [jumlah]` | Error terbaru dan pesan dead-letter | admin |
| `.health` | Kesehatan bot: memori, antrean, provider, koneksi Meta, cadangan terakhir | admin |
| `.logs [n]` | Tampilkan n baris log terakhir (maks 40; nomor dan token sudah disamarkan) | admin |
| `.maintenance on\|off` | Nyalakan/matikan mode maintenance (hanya admin yang dilayani) | admin |
| `.setlimit <fitur> <jumlah\|reset>` | Atur batas harian per pengguna untuk sebuah fitur (0 = tanpa batas, reset = kembali default) | admin |
| `.stats` | Statistik pesan, pengguna, dan pemakaian fitur | admin |
| `.unban <nomor>` | Cabut ban pengguna | admin |


Selain itu: pengguna yang mengirim teks biasa (bukan perintah) dijawab AI bila AI dikonfigurasi dan aktif; voice note otomatis ditranskripsi bila `.stt auto on`.

### Fitur yang terpengaruh batas Meta

- **Pesan di luar jendela 24 jam** hanya via template yang disetujui (berbayar) → pengingat/broadcast.
- **Stiker**: WebP 512×512; statis ≤ 100 KB, animasi ≤ 500 KB (bot mengompres sampai muat; bila tidak muat, memberi pesan jelas).
- **Tombol** maksimal 3, **daftar** maksimal 10 baris — bot memotong tombol berlebih dan menolak daftar >10 baris.
- **Ukuran media** dibatasi `MAX_DOWNLOAD_MB` (default 25) dan batas Meta per jenis media.
- **Teks panjang** dipecah per 4000 karakter.
- **Teks pada stiker animasi** belum didukung (bot memberi tahu dengan jujur).

---

## 7. Keamanan & privasi

- Webhook **wajib** bertanda tangan HMAC valid; tanpa `WA_APP_SECRET` semua POST ditolak (503).
- Rahasia hanya di `.env` (izin 600, tidak masuk git). Log menyamarkan token, kunci API, dan nomor telepon (`6281****789`).
- Guard AI: teks pengguna dibungkus sebagai data, permintaan membocorkan prompt/`.env`/kunci ditolak sebelum menyentuh provider, jawaban disaring dari canary/rahasia/potongan system prompt.
- `.mydata` mengekspor data pengguna; `.deletemydata` menghapus (konfirmasi 2 langkah dengan kode sekali pakai).
- Broadcast: pratinjau → kode konfirmasi → hanya pengguna opt-in, setiap pesan memuat cara berhenti.
- `/health` dan `/metrics` butuh token admin; header keamanan lewat helmet.
- `npm audit` melaporkan 1 temuan pada `zod` (memori pada koleksi sangat besar). Bot hanya memakai zod untuk memvalidasi `.env` dan metadata command, bukan input pengguna, sehingga risikonya rendah; zod ditahan di 3.x karena 4.x mengubah API.

---

## 8. Pemeliharaan

| Tugas | Cara |
|---|---|
| Cadangan | Otomatis (`BACKUP_CRON`, simpan `BACKUP_RETENTION_DAYS`); manual: `npm run backup` atau `.backup` |
| Pulihkan | Hentikan bot, salin file cadangan di `data/backups/` ke `data/bot.db`, hapus `bot.db-wal`/`-shm`, jalankan lagi |
| Kesehatan | `.health` (admin), `curl -H "Authorization: Bearer $ADMIN_API_TOKEN" localhost:3000/health` |
| Log | `logs/bot-YYYY-MM-DD.log` (dihapus otomatis sesuai `LOG_RETENTION_DAYS`), `.logs`, `.errors` |
| Perbarui | `git pull` / ganti file → `npm install` → `npm test` → `pm2 restart wa-bot` (migrasi DB jalan otomatis) |
| Alert admin | Token Meta ditolak, memori tinggi, antrean menumpuk, kuota AI 80% → dikirim ke admin (dibatasi agar tidak spam; di luar jendela 24 jam butuh `WA_TEMPLATE_ALERT`) |

---

## 9. Pemecahan masalah

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `Konfigurasi bot belum lengkap` | `.env` belum diisi | Baca daftar isian yang disebut, lalu `npm run check` |
| Verifikasi webhook gagal di Meta | Verify token beda / tunnel mati / URL salah | Samakan `WA_VERIFY_TOKEN`; cek `curl https://bot.domain/webhook?hub.mode=subscribe&hub.verify_token=…&hub.challenge=1` |
| Pesan masuk tapi tidak ada balasan | Webhook belum subscribe `messages`; `WA_APP_SECRET` salah (lihat 401 di log: "tanda tangan tidak valid") | Subscribe field; cek App Secret |
| Balasan hanya dalam jendela 24 jam | Aturan Meta | Pengguna harus menulis dulu, atau pakai template |
| Error 131047 | Mengirim di luar jendela 24 jam tanpa template | Pakai template (pengingat/broadcast sudah otomatis) |
| Error 190 / token ditolak | Token kedaluwarsa/dicabut | Buat System User token permanen; perbarui `.env`; restart |
| Stiker animasi gagal / terlalu besar | Video terlalu panjang/rumit | Pakai video ≤ 6 detik |
| OCR gagal pertama kali | Data bahasa belum terunduh (butuh internet sekali) | Pastikan koneksi; atau isi `OCR_LANG_PATH` ke folder `*.traineddata` |
| `.tts` gagal | `TTS_PROVIDER=espeak` tanpa `espeak-ng`, atau API belum diisi | `sudo apt install espeak-ng` / isi `TTS_*` |
| Bot mati saat PC tidur / WSL berhenti | Lihat 3.1 poin 5 | `vmIdleTimeout=-1`, Task Scheduler, matikan sleep |
| `EADDRINUSE` | Port dipakai | Ubah `PORT` atau `lsof -i :3000` |
| SQLite lambat/terkunci di WSL | Proyek di `/mnt/c` | Pindahkan ke `~/` |

---

## 10. Batasan yang jujur

- **Tidak ada jaminan "100% tidak diblokir" atau "100% uptime".** Bot memakai API resmi dan menaati aturan opt-in/jendela 24 jam, yang menurunkan risiko, tetapi kualitas akun, laporan spam pengguna, dan kebijakan Meta di luar kendali bot. Uptime bergantung pada PC/WSL/listrik/internet Anda.
- **Yang diuji di lingkungan pengembangan** (Linux, tanpa akun Meta): 142 tes vitest + 27 skenario simulator + PM2 restart setelah `kill -9` + shutdown rapi. Adapter Meta diuji terhadap **Graph API palsu** (bentuk permintaan, klasifikasi error, unduh/unggah media), bukan Meta asli.
- **Belum teruji** (butuh Anda): koneksi ke akun Meta asli (pengiriman nyata, verifikasi webhook nyata, template, kualitas), WSL2 + systemd + Task Scheduler di Windows Anda, PM2 di Windows/WSL, Cloudflare Tunnel, provider AI/STT/TTS sungguhan (diuji dengan server palsu), TTS `espeak-ng` (tidak terpasang di lingkungan uji), unduhan data bahasa OCR pada pemakaian pertama (diuji dengan data lokal). Lihat `docs/CHECKLIST-UJI-MANUAL.md`.
- Versi Graph API (`v25.0`) dan syarat Meta bisa berubah; cek dokumentasi resmi bila ada galat setelah pembaruan.
- Teks pada stiker animasi belum didukung.
