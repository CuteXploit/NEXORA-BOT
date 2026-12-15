import { createApp, startServices, stopServices } from './bootstrap.js';
import { listen } from './server.js';
import { ConfigError } from './config/env.js';

async function main() {
  let app;
  try {
    app = await createApp();
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error('\n' + err.message + '\n');
      process.exit(1);
    }
    throw err;
  }
  const { logger, env } = app;

  startServices(app);
  try {
    await listen(app);
  } catch (err) {
    logger.error({ err: err.message }, 'server gagal start');
    console.error('\n' + err.message + '\n');
    process.exit(1);
  }
  logger.info(
    { adapter: app.adapter.name, tz: env.BOT_TZ, commands: app.registry.commands.length, ai: app.ai.configured },
    `${env.BOT_NAME} siap`,
  );
  if (app.adapter.name === 'baileys') {
    const url = `http://${env.HOST && env.HOST !== '0.0.0.0' ? env.HOST : 'localhost'}:${app.server.address().port}/dashboard`;
    logger.info(`Dashboard WhatsApp: ${url}  (login dengan ADMIN_API_TOKEN)`);
    console.log(`\n  Dashboard WhatsApp: ${url}\n  Login dengan ADMIN_API_TOKEN dari file .env\n`);
  }
  if (app.adapter.name === 'console') {
    logger.warn('ADAPTER=console: bot belum terhubung ke WhatsApp. Gunakan "npm run chat" atau "npm run simulate", atau set ADAPTER=baileys (QR) / ADAPTER=cloud.');
  }

  // --- shutdown rapi ---
  let stopping = false;
  async function shutdown(signal, code = 0) {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'shutdown: berhenti menerima permintaan');
    const force = setTimeout(() => {
      logger.error('shutdown melewati batas waktu, keluar paksa');
      process.exit(1);
    }, 15000);
    force.unref();
    try {
      await new Promise((r) => (app.server ? app.server.close(() => r()) : r()));
      await stopServices(app);
      app.logger.closeFiles?.();
      app.db.close();
    } catch (err) {
      console.error('error saat shutdown:', err);
      code = 1;
    }
    process.exit(code);
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // --- penanganan error global ---
  process.on('unhandledRejection', (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    logger.error({ err: err.message, stack: err.stack }, 'unhandledRejection');
    try {
      app.repos.errors.add({ source: 'unhandledRejection', message: err.message, stack: err.stack });
      app.notifier.notify('unhandled', `unhandledRejection: ${err.message.slice(0, 200)}`);
    } catch {
      /* diabaikan */
    }
  });
  process.on('uncaughtException', (err) => {
    logger.fatal({ err: err.message, stack: err.stack }, 'uncaughtException');
    try {
      app.repos.errors.add({ level: 'fatal', source: 'uncaughtException', message: err.message, stack: err.stack });
      app.notifier.notify('fatal', `Error kritis, bot restart: ${err.message.slice(0, 200)}`, { throttleMs: 0 });
    } catch {
      /* diabaikan */
    }
    // beri waktu antrean keluar mengirim notifikasi, lalu biarkan PM2 menyalakan ulang
    setTimeout(() => shutdown('uncaughtException', 1), 1500);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
