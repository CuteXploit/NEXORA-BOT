import { buildContext } from './context.js';
import { UserError } from '../utils/errors.js';
import { isOptOutWord, applyOptOut } from '../middleware/optin.js';
import { banCheck, allowlistCheck, commandAccessCheck } from '../middleware/auth.js';
import { maintenanceCheck } from '../middleware/maintenance.js';
import { rateLimitCheck, duplicateCheck } from '../middleware/rateLimit.js';
import { cooldownCheck } from '../middleware/cooldown.js';
import { quotaCheck } from '../middleware/quotaCheck.js';
import { t } from '../utils/i18n.js';
import { maskNumber } from '../utils/phone.js';

const MEDIA_TYPES = new Set(['image', 'video', 'audio', 'document', 'sticker']);

/** Mengembalikan fungsi handle(msg) yang menjalankan seluruh alur: pesan masuk -> middleware -> command -> balasan. */
export function createMessageHandler(app) {
  const { env, repos, logger, registry } = app;
  const errorBursts = new Map(); // command -> timestamps

  async function runMiddleware(mctx, chain) {
    for (const check of chain) {
      const r = check(mctx);
      if (r) {
        if (r.reply) mctx.reply(r.reply);
        return true; // dihentikan
      }
    }
    return false;
  }

  function reportError(mctx, err, where) {
    logger.error({ err: err.message, stack: err.stack, command: where, user: maskNumber(mctx.user.number) }, 'error saat menjalankan command');
    repos.errors.add({ source: `command:${where}`, message: err.message, stack: err.stack, context: { user: maskNumber(mctx.user.number) } });
    const now = Date.now();
    const arr = (errorBursts.get(where) ?? []).filter((x) => now - x < 10 * 60 * 1000);
    arr.push(now);
    errorBursts.set(where, arr);
    if (arr.length >= 5) app.notifier.notify(`burst:${where}`, `Command ${where} gagal ${arr.length}x dalam 10 menit. Cek .errors atau .logs.`);
    mctx.reply(mctx.t('error_generic'));
  }

  /** Auto-reply AI di chat pribadi: saklar admin menyala, AI siap, dan pengguna tidak memilih .ai off. */
  function privateAutoActive(user) {
    if (!app.ai.privateAutoReply || !app.ai.configured || !app.ai.globalEnabled) return false;
    return repos.ai.prefs.get(user.id, 'enabled', null, 'default') !== '0';
  }

  async function execute(mctx, command) {
    mctx.command = command;
    const feature = registry.featureOf(command);
    const day = app.quota.today();
    repos.usage.hit(day, feature, mctx.user.id);
    try {
      await command.run(mctx);
    } catch (err) {
      repos.usage.hit(day, feature, mctx.user.id, -1); // gagal: kuota dikembalikan
      if (err instanceof UserError) {
        // kesalahan input pengguna tetap dihitung sebagai pemakaian ringan
        repos.usage.hit(day, feature, mctx.user.id, 1);
        mctx.reply(err.message);
      } else {
        reportError(mctx, err, command.name);
      }
    }
  }

  return async function handle(msg) {
    const now = Date.now();
    if (env.WA_BUSINESS_NUMBER && msg.from === env.WA_BUSINESS_NUMBER) return; // jangan membalas diri sendiri
    if (msg.type === 'other') {
      logger.debug({ type: msg.rawType }, 'tipe pesan tidak didukung diabaikan');
      return;
    }

    // --- grup yang dimatikan admin (.bot off): abaikan semuanya kecuali .bot on dari admin ---
    if (msg.isGroup && repos.settings.getBool(`group_muted:${msg.chatId}`, false)) {
      const txt = (msg.text || '').trim();
      const cmd = msg.type === 'text' && txt.startsWith(env.COMMAND_PREFIX) ? registry.resolve(txt)?.command : null;
      if (!(cmd?.name === 'bot' && app.notifier.isAdmin(msg.from))) return;
    }

    // --- pengguna & riwayat ---
    let user = repos.users.ensure(msg.from, msg.name, now);
    const isFirst = !user.welcomed_at;
    user = repos.users.touchInbound(user.id, { now, name: msg.name });
    repos.messages.add({
      userId: user.id, direction: 'in', waId: msg.id, type: msg.type, body: msg.text || null,
      mediaId: msg.mediaId ?? null, mime: msg.mime ?? null, replyTo: msg.replyTo ?? null, now,
    });
    if (msg.mediaId) user = repos.users.rememberMedia(user.id, msg.mediaId, msg.type, now);

    const mctx = buildContext(app, msg, user);

    // tandai terbaca + indikator mengetik (gagal tidak boleh menghentikan alur)
    Promise.resolve(app.adapter.markReadAndType(msg.id)).catch((e) => logger.debug({ err: e.message }, 'markRead gagal'));

    // --- opt-out selalu didahulukan dan tidak bisa diblokir ---
    if (msg.type === 'text' && isOptOutWord(msg.text)) {
      applyOptOut(app, user);
      repos.users.update(user.id, { welcomed_at: user.welcomed_at ?? now });
      mctx.reply(t(user.lang, 'opted_out'));
      return;
    }

    // --- parsing command ---
    const text = (msg.text || '').trim();
    const parsed = text.startsWith(env.COMMAND_PREFIX) ? registry.resolve(text) : null;
    if (parsed?.command) {
      mctx.command = parsed.command;
      mctx.args = parsed.args;
      mctx.rawArgs = parsed.rawArgs;
      mctx.eff = registry.effective(parsed.command, repos);
    }

    // --- gerbang umum ---
    if (await runMiddleware(mctx, [banCheck, maintenanceCheck, allowlistCheck])) return;

    // --- sambutan pertama ---
    if (isFirst) {
      mctx.reply(
        t(user.lang, 'welcome', { name: msg.name ? ` ${msg.name}` : '', bot: env.BOT_NAME, purpose: env.BOT_PURPOSE }) +
          (!msg.isGroup && privateAutoActive(user) ? `\n\n${t(user.lang, 'ai_auto_note')}` : ''),
      );
      user = repos.users.update(user.id, { welcomed_at: now });
      mctx.user = user;
    }

    if (await runMiddleware(mctx, [rateLimitCheck, duplicateCheck])) return;

    // --- bukan command: AI otomatis, transkrip otomatis, atau petunjuk ---
    if (!parsed) {
      if (msg.type === 'audio' && user.stt_auto && msg.voice) {
        const stt = registry.byName('stt');
        if (stt) {
          mctx.auto = true;
          mctx.eff = registry.effective(stt, repos);
          mctx.command = stt;
          if (await runMiddleware(mctx, [cooldownCheck, quotaCheck])) return;
          return execute(mctx, stt);
        }
      }
      // Grup: mode AI hanya aktif jika dinyalakan (.ai on). Chat pribadi: auto-reply aktif secara bawaan selama admin
      // tidak mematikannya (.autoreply pribadi off) dan pengguna belum memilih .ai off.
      const aiPref = repos.ai.prefs.get(msg.isGroup ? 0 : user.id, 'enabled', null, msg.isGroup ? msg.chatId : 'default');
      const aiOn = msg.isGroup ? aiPref === '1' : privateAutoActive(user);
      const groupAutoReplyPref = msg.isGroup ? repos.ai.prefs.get(0, 'auto_reply', null, msg.chatId) : null;
      const groupAutoReply = Boolean(msg.isGroup && (groupAutoReplyPref === null
        ? repos.settings.getBool('autoreply_groups', false)
        : groupAutoReplyPref === '1'));
      const groupMention = Boolean(msg.isGroup && msg.botMentioned);
      if (groupAutoReply && !app.ai.globalEnabled) return; // admin mematikan AI global: jangan spam error ke grup
      if ((aiOn || groupMention || groupAutoReply) && msg.type === 'text' && text) {
        const ai = registry.byName('ai');
        mctx.auto = true;
        // Sertakan nama pengirim agar AI memahami alur percakapan grup dan siapa yang berbicara.
        mctx.rawArgs = msg.isGroup
          ? `${groupAutoReply ? `[${msg.name || msg.from}] ` : ''}${text.replace(/@\d{5,16}/g, '').trim()}`
          : text;
        mctx.args = mctx.rawArgs.split(/\s+/);
        mctx.eff = registry.effective(ai, repos);
        mctx.command = ai;
        if (await runMiddleware(mctx, [commandAccessCheck, cooldownCheck, quotaCheck])) return;
        return execute(mctx, ai);
      }
      if (MEDIA_TYPES.has(msg.type) && !text) {
        if (!isFirst) mctx.reply(mctx.t('media_hint'));
        return;
      }
      if (!isFirst && text) {
        mctx.reply(user.lang === 'en' ? 'Type *.menu* to see what I can do.' : 'Ketik *.menu* untuk melihat fitur yang tersedia.');
      }
      return;
    }

    if (!parsed.command) {
      mctx.reply(mctx.t('unknown_command', { cmd: `${env.COMMAND_PREFIX}${parsed.attempted}` }));
      return;
    }

    // --- gerbang per command ---
    if (await runMiddleware(mctx, [commandAccessCheck, cooldownCheck, quotaCheck])) return;
    return execute(mctx, parsed.command);
  };
}
