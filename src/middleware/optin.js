import { OPT_OUT_WORDS } from '../config/constants.js';
import { normalizeWord } from '../utils/text.js';

/** Apakah seluruh isi pesan adalah permintaan berhenti ("stop", "berhenti", "unsubscribe"). */
export function isOptOutWord(text) {
  return OPT_OUT_WORDS.includes(normalizeWord(text));
}

/** Opt-out seketika: simpan status dan batalkan semua pesan yang bot mulai sendiri. */
export function applyOptOut(app, user) {
  app.repos.users.setOptOut(user.id);
  const suppressed = app.repos.reminders.suppressAllForUser(user.id);
  // pesan inisiatif bot yang masih mengantre untuk pengguna ini dibatalkan
  for (const row of app.repos.outbox.pendingForNumber(user.number)) {
    if (row.category !== 'reply') app.repos.outbox.markDead(row.id, 'pengguna berhenti (opt-out)');
  }
  return suppressed;
}

export function applyOptIn(app, user) {
  return app.repos.users.setOptIn(user.id);
}

/** Bot hanya boleh memulai percakapan jika pengguna opt-in, tidak diban. */
export function canInitiate(user) {
  return !!user && user.opted_in === 1 && user.banned === 0;
}
