// PM2: pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'wa-bot',
      script: 'src/app.js',
      cwd: __dirname,
      instances: 1, // satu proses saja: SQLite + antrean berurutan; jangan pakai mode cluster
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 50,
      min_uptime: '20s', // crash cepat berulang dihitung sebagai gagal start
      exp_backoff_restart_delay: 200, // jeda restart naik bertahap (200ms → maks ~15 dtk)
      max_memory_restart: '700M', // restart bersih jika memori membengkak
      kill_timeout: 20000, // beri waktu shutdown rapi (antrean keluar dikuras)
      time: true,
      merge_logs: true,
      out_file: 'logs/pm2-out.log',
      error_file: 'logs/pm2-error.log',
      env: { NODE_ENV: 'production' },
    },
  ],
};
