// Cadangan manual database: npm run backup
import { createApp } from '../src/bootstrap.js';
import { backupDatabase, listBackups } from '../src/services/maintenance.js';
import { ConfigError } from '../src/config/env.js';

try {
  const app = await createApp();
  const { file } = await backupDatabase(app, 'manual');
  console.log(`✅ Cadangan dibuat: ${file}`);
  console.log('Daftar cadangan:');
  for (const b of listBackups(app.paths.backups)) console.log(`  - ${b.name} (${Math.round(b.size / 1024)} KB)`);
  app.logger.closeFiles?.();
  app.db.close();
} catch (err) {
  console.error(err instanceof ConfigError ? '\n' + err.message : err);
  process.exit(1);
}
