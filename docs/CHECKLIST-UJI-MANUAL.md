# Checklist uji

Legenda: ✅ **lulus di lingkungan pengembangan** (tes otomatis / simulator / uji langsung) · ⬜ **belum teruji** — perlu Anda uji di akun Meta / PC Anda.

## A. Sudah diuji di sini

| Area | Bukti |
|---|---|
| Kalkulator aman (tanpa eval, tolak kode/pangkat/kurung berlebih) | ✅ `tests/unit.test.js` |
| Waktu & pengingat (`10m`, `2 jam`, `17:30`, `besok 08:00`, tanggal) | ✅ unit + alur |
| Tanda tangan webhook HMAC benar/salah/dimodifikasi | ✅ unit + HTTP |
| GET verifikasi webhook (benar/salah) | ✅ HTTP + simulator |
| Dedupe pesan (ID sama 3x → 1 balasan) | ✅ alur + HTTP + simulator |
| Payload rusak / kosong tidak membuat bot crash | ✅ HTTP |
| Opt-in `.start`, opt-out `stop/berhenti/unsubscribe/.stop`, pengingat dibatalkan | ✅ alur |
| `.mydata` (ekspor JSON) & `.deletemydata` (2 langkah, sekali pakai, pengguna lain aman) | ✅ alur + simulator |
| Akses admin (10 perintah admin ditolak untuk pengguna biasa), ban/unban, maintenance, allowlist, `.config cmd` | ✅ alur |
| Broadcast 2 langkah, hanya opt-in, template di luar jendela 24 jam | ✅ alur + simulator |
| Outbox: jendela 24 jam, retry backoff, dead-letter, lanjut setelah restart, pecah 4000 karakter | ✅ alur |
| AI: jawaban, memori & `.reset`, kuota harian, penolakan prompt injection, filter kebocoran prompt/kunci, error provider ramah, circuit breaker, `.ai global off` | ✅ alur (provider palsu) |
| Rate limit, cooldown, `.setlimit` | ✅ alur |
| Stiker statis ≤ 100 KB 512×512 (termasuk foto berderau), stiker animasi ≤ 500 KB (dari video & GIF) | ✅ media |
| `.toimg`, `.tovideo`, `.compress`, `.resize`, `.format` (gambar/audio/video), `.mediainfo` (gambar/video/PDF), `.toaudio`, `.qr` | ✅ media |
| File palsu (isi acak berekstensi gambar) ditolak lewat magic bytes | ✅ media |
| OCR membaca teks dengan data bahasa lokal | ✅ media |
| `.summarize` PDF | ✅ alur + simulator |
| STT/TTS lewat server palsu kompatibel OpenAI | ✅ simulator |
| Adapter Meta terhadap Graph API **palsu**: URL, header Bearer, body teks/template/media/typing indicator, tombol ≤3, daftar ≤10, klasifikasi error (131047/130429/190/500/jaringan), token tidak bocor di error, unduh media 2 langkah | ✅ `tests/http.test.js` |
| `/health` & `/metrics` butuh token; header helmet | ✅ HTTP |
| Penyamaran log (token, kunci, nomor telepon) | ✅ unit |
| Shutdown rapi pada SIGTERM; restart otomatis PM2 setelah `kill -9` (Linux) | ✅ uji langsung |
| Migrasi database idempoten; registry tanpa nama/alias ganda | ✅ alur |
| Tidak ada rahasia di source; tidak ada `eval`/shell/Baileys | ✅ pencarian kode |

## B. Belum teruji — perlu Anda

Centang setelah Anda coba.

### Meta / WhatsApp asli
- [ ] `npm run check` menampilkan nomor & kualitas akun (token + Phone Number ID diterima Meta)
- [ ] Verifikasi webhook di dashboard Meta berhasil, field `messages` ter-subscribe
- [ ] Kirim `.ping` dari HP → balasan masuk; sambutan muncul sekali
- [ ] Indikator "mengetik" tampil
- [ ] Menu interaktif (tombol/daftar) tampil di HP
- [ ] Kirim gambar + caption `.sticker` → stiker muncul & bisa dipakai di HP
- [ ] Stiker animasi dari video diterima tanpa ditolak WhatsApp
- [ ] Voice note masuk → `.stt` (butuh provider STT); `.tts` → voice note terdengar
- [ ] Template `bot_reminder` disetujui; `.remind 1m tes` setelah >24 jam sejak chat terakhir → pesan template diterima
- [ ] Template `bot_broadcast` disetujui; broadcast ke 1 nomor uji opt-in
- [ ] Balas `STOP` → konfirmasi opt-out; pengingat berikutnya tidak terkirim
- [ ] Status "failed" dari Meta tercatat di `.errors`
- [ ] Token dicabut sengaja → admin menerima peringatan token ditolak

### Lingkungan Anda
- [ ] WSL2 + systemd aktif; `vmIdleTimeout=-1`; bot tetap hidup setelah semua jendela terminal ditutup
- [ ] Task Scheduler menyalakan WSL saat Windows boot; PM2 (`pm2 startup` + `pm2 save`) menyalakan bot
- [ ] Restart Windows → bot kembali online tanpa tindakan manual
- [ ] Cloudflare Tunnel jalan sebagai service; URL stabil
- [ ] `pm2 install pm2-logrotate` aktif
- [ ] Cadangan otomatis muncul di `data/backups/` pada jam `BACKUP_CRON`; uji pulihkan dari cadangan

### Provider
- [ ] AI dengan provider asli (jawaban, kuota, rate limit 429 dari provider)
- [ ] TTS `espeak-ng` lokal (tidak terpasang di lingkungan uji)
- [ ] OCR pada pemakaian pertama tanpa `OCR_LANG_PATH` (mengunduh data bahasa)
- [ ] `.weather` & `.convert` mata uang (butuh internet; belum diuji ke layanan asli)

## C. Uji manual singkat setelah semua terpasang (±15 menit)

1. `npm run check` → semua ✅.
2. Dari HP: `.ping`, `.menu`, `.calc 2+2*3`, `.sticker` (kirim gambar), `.qr halo`.
3. `.start`, `.remind 2m tes`, tunggu pengingat.
4. `stop` → `.start` lagi.
5. `.mydata`, lalu `.deletemydata` + kode.
6. Admin: `.health`, `.stats`, `.backup`.
7. `pm2 restart wa-bot` saat berjalan → bot pulih, tidak ada pesan ganda.

## Uji dukungan WhatsApp Group (Baileys)
1. Hubungkan akun melalui QR seperti biasa dan pastikan dashboard menunjukkan status **connected**.
2. Tambahkan nomor bot ke grup uji yang kamu kelola.
3. Kirim `.menu`, `.ping`, dan `.help` dari akun anggota. Pastikan balasan muncul di grup, bukan chat pribadi anggota.
4. Mention bot menggunakan fitur mention WhatsApp, lalu kirim pertanyaan teks. Bot harus menjawab di grup (AI harus dikonfigurasi dan aktif secara global).
5. Uji `.ai on` dan `.ai off` di dua grup berbeda; preferensi serta riwayat AI masing-masing grup harus terpisah. `.reset` hanya menghapus memori pada chat saat ini.
6. Uji juga chat pribadi: `.ping` dan mention-free `.ai` otomatis sesuai preferensi pribadi harus tetap berjalan.
7. Ulangi dengan anggota non-admin dan admin untuk memastikan pemeriksaan hak akses tetap memakai nomor anggota, bukan JID grup.
