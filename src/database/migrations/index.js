// Daftar migrasi berurutan. Untuk menambah tabel/kolom di masa depan:
// buat file 002_nama.js dengan { version: 2, name, up(db) } lalu tambahkan di bawah.
// Jangan pernah mengubah migrasi yang sudah dijalankan.
import m001 from './001_init.js';
import m002 from './002_group_ai.js';
import m003 from './003_game_scores.js';

export const migrations = [m001, m002, m003];
