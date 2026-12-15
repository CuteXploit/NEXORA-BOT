import { detectType } from '../utils/magic.js';
import { UserError } from '../utils/errors.js';
import { MB, MEDIA_RECENT_MS } from '../config/constants.js';
import { formatBytes } from '../utils/text.js';

const KIND_LABEL = { image: 'gambar', video: 'video', audio: 'audio', document: 'dokumen' };

/**
 * Mengambil media untuk sebuah perintah, dengan urutan prioritas:
 *   1. media yang dikirim bersama pesan (caption),
 *   2. media dari pesan yang dibalas (reply),
 *   3. media terakhir dari pengguna ini dalam 10 menit terakhir.
 * Tipe file diperiksa dari magic bytes, bukan dari MIME kiriman pengirim.
 */
export async function fetchMedia(mctx, { kinds = ['image', 'video', 'audio', 'document'], maxBytes, allowRecent = true } = {}) {
  const { app, msg, user } = mctx;
  let mediaId = null;
  let source = null;

  if (msg.mediaId) {
    mediaId = msg.mediaId;
    source = 'message';
  } else if (msg.replyTo) {
    const row = app.repos.messages.findByWaId(msg.replyTo);
    if (row?.media_id) {
      mediaId = row.media_id;
      source = 'reply';
    }
  }
  if (!mediaId && allowRecent && user.last_media_id && Date.now() - (user.last_media_at ?? 0) < MEDIA_RECENT_MS) {
    mediaId = user.last_media_id;
    source = 'recent';
  }
  if (!mediaId) throw new UserError(mctx.t('no_media'), { code: 'no_media' });

  const limit = maxBytes ?? app.env.MAX_DOWNLOAD_MB * MB;
  const { buffer } = await app.adapter.downloadMedia(mediaId, { maxBytes: limit });
  if (buffer.length > limit) throw new UserError(`File terlalu besar (${formatBytes(buffer.length)}). Batas ${formatBytes(limit)}.`);

  const detected = detectType(buffer);
  if (detected.kind === 'unknown') throw new UserError('Format file tidak dikenali atau tidak didukung.', { code: 'unsupported' });
  if (kinds && !kinds.includes(detected.kind)) {
    const want = kinds.map((k) => KIND_LABEL[k] || k).join(' / ');
    throw new UserError(`File yang dikirim bertipe ${detected.mime}, sedangkan perintah ini membutuhkan ${want}.`, { code: 'unsupported' });
  }
  return { buffer, size: buffer.length, source, ...detected };
}
