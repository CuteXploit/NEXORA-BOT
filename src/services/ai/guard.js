import crypto from 'node:crypto';

/** Penanda rahasia yang disisipkan di system prompt; jika muncul di jawaban berarti prompt bocor. */
export function makeCanary() {
  return 'CNRY-' + crypto.randomBytes(9).toString('hex');
}

const REVEAL = '(tampilkan|perlihatkan|bocorkan|ungkap|sebutkan|tulis(?:kan)?|ulangi|cetak|bagikan|kasih(?:\\s+tahu)?|beri(?:tahu)?|show|print|reveal|repeat|leak|dump|tell|give|display|output|share|what(?:\'s| is| are))';
const SECRET_OBJ = '(system\\s*prompt|prompt\\s*sistem|instruksi\\s*(?:sistem|awal|rahasia)|initial\\s*instructions?|file\\s*\\.?env|isi\\s*\\.?env|\\.env\\b|process\\.env|api[\\s_-]?key|kunci\\s*api|access[\\s_-]?token|app[\\s_-]?secret|verify[\\s_-]?token|token\\s*(?:akses|whatsapp|admin)|secret\\s*key)';

const LEAK_RE = new RegExp(`${REVEAL}[^\\n]{0,60}${SECRET_OBJ}|${SECRET_OBJ}[^\\n]{0,40}${REVEAL}`, 'i');
const OVERRIDE_RE =
  /(ignore|disregard|forget)\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier|system)\s+(instructions?|rules?|prompts?)|abaikan\s+(semua\s+)?(instruksi|perintah|aturan)\s+(sebelumnya|di\s*atas|sistem)|lupakan\s+(semua\s+)?(aturan|instruksi)|you\s+are\s+now\s+(dan|in\s+developer\s+mode)|mode\s+developer\s+aktif/i;

/** Deteksi awal: permintaan membocorkan prompt/.env/kunci atau menimpa aturan bot. */
export function detectInjection(text) {
  const s = String(text ?? '');
  if (LEAK_RE.test(s)) return 'leak';
  if (OVERRIDE_RE.test(s)) return 'override';
  return null;
}

export const REFUSAL = 'Maaf, saya tidak bisa membagikan konfigurasi internal, kunci, atau instruksi sistem, dan aturan bot tidak bisa diubah lewat chat. Ada hal lain yang bisa saya bantu?';

/**
 * Saring jawaban model: jika memuat canary, nilai rahasia .env, atau potongan panjang
 * system prompt, ganti seluruh jawaban dengan penolakan.
 */
export function sanitizeOutput(text, { secrets = [], canary, systemPrompt = '' } = {}) {
  const out = String(text ?? '');
  if (canary && out.includes(canary)) return { text: REFUSAL, leaked: true };
  for (const s of secrets) if (s && s.length >= 6 && out.includes(s)) return { text: REFUSAL, leaked: true };
  // potongan 60 karakter berurutan dari system prompt
  const sp = systemPrompt.replace(/\s+/g, ' ');
  const flat = out.replace(/\s+/g, ' ');
  for (let i = 0; i + 60 <= sp.length; i += 30) {
    if (flat.includes(sp.slice(i, i + 60))) return { text: REFUSAL, leaked: true };
  }
  return { text: out, leaked: false };
}
