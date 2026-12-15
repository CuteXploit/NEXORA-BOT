import { canInitiate } from '../../middleware/optin.js';

/**
 * Mengirim pengingat yang jatuh tempo. Pengingat yang terlewat saat bot mati juga
 * dikirim begitu bot hidup lagi; di luar jendela layanan 24 jam dikirim lewat template.
 */
export function createReminderRunner(app) {
  const { env, repos, outbox, logger } = app;
  return function runDueReminders(now = Date.now()) {
    const due = repos.reminders.due(now, 50);
    let sent = 0;
    for (const r of due) {
      const user = repos.users.getById(r.user_id);
      if (!canInitiate(user)) {
        // pengguna berhenti (opt-out) atau diban: tidak ada pesan yang bot mulai sendiri
        repos.reminders.markSuppressed(r.id);
        continue;
      }
      const late = now - r.due_at > 60 * 1000;
      const text = `⏰ *Pengingat*\n${r.text}${late ? '\n\n_(terlambat dikirim karena bot sempat tidak aktif)_' : ''}`;
      outbox.enqueue(
        r.number,
        { type: 'text', text },
        { category: 'initiated', template: { name: env.WA_TEMPLATE_REMINDER, lang: env.WA_TEMPLATE_LANG, params: [r.text] } },
      );
      repos.reminders.markSent(r.id, now);
      sent++;
    }
    if (sent) logger.info({ count: sent }, 'pengingat dikirim ke antrean');
    return sent;
  };
}
