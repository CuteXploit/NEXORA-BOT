// Deteksi tipe file dari magic bytes (bukan dari ekstensi atau MIME yang dikirim pengirim).

const startsWith = (buf, bytes, offset = 0) => bytes.every((b, i) => buf[offset + i] === b);
const ascii = (buf, from, to) => buf.subarray(from, to).toString('latin1');

/**
 * @param {Buffer} buf
 * @returns {{kind:'image'|'video'|'audio'|'document'|'unknown', ext:string, mime:string, animated?:boolean}}
 */
export function detectType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return { kind: 'unknown', ext: '', mime: 'application/octet-stream' };

  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { kind: 'image', ext: 'jpg', mime: 'image/jpeg' };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', ext: 'png', mime: 'image/png' };
  if (ascii(buf, 0, 6) === 'GIF87a' || ascii(buf, 0, 6) === 'GIF89a') return { kind: 'image', ext: 'gif', mime: 'image/gif', animated: true };
  if (ascii(buf, 0, 2) === 'BM') return { kind: 'image', ext: 'bmp', mime: 'image/bmp' };
  if (startsWith(buf, [0x49, 0x49, 0x2a, 0x00]) || startsWith(buf, [0x4d, 0x4d, 0x00, 0x2a]))
    return { kind: 'image', ext: 'tiff', mime: 'image/tiff' };

  if (ascii(buf, 0, 4) === 'RIFF') {
    const form = ascii(buf, 8, 12);
    if (form === 'WEBP') {
      // VP8X dengan bit animasi (0x02) pada flag
      let animated = false;
      if (ascii(buf, 12, 16) === 'VP8X' && buf.length > 20) animated = (buf[20] & 0x02) !== 0;
      return { kind: 'image', ext: 'webp', mime: 'image/webp', animated };
    }
    if (form === 'WAVE') return { kind: 'audio', ext: 'wav', mime: 'audio/wav' };
    if (form === 'AVI ') return { kind: 'video', ext: 'avi', mime: 'video/x-msvideo' };
  }

  if (ascii(buf, 4, 8) === 'ftyp') {
    const brand = ascii(buf, 8, 12);
    if (['heic', 'heix', 'mif1', 'msf1'].includes(brand)) return { kind: 'image', ext: 'heic', mime: 'image/heic' };
    if (brand === 'avif') return { kind: 'image', ext: 'avif', mime: 'image/avif' };
    if (['M4A ', 'M4B ', 'M4P '].includes(brand)) return { kind: 'audio', ext: 'm4a', mime: 'audio/mp4' };
    if (brand === '3gp4' || brand === '3gp5' || brand === '3gp6') return { kind: 'video', ext: '3gp', mime: 'video/3gpp' };
    if (brand === 'qt  ') return { kind: 'video', ext: 'mov', mime: 'video/quicktime' };
    return { kind: 'video', ext: 'mp4', mime: 'video/mp4' };
  }

  if (startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3])) {
    const head = ascii(buf, 0, Math.min(buf.length, 64)).toLowerCase();
    return head.includes('webm')
      ? { kind: 'video', ext: 'webm', mime: 'video/webm' }
      : { kind: 'video', ext: 'mkv', mime: 'video/x-matroska' };
  }
  if (ascii(buf, 0, 4) === 'OggS') return { kind: 'audio', ext: 'ogg', mime: 'audio/ogg' };
  if (ascii(buf, 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return { kind: 'audio', ext: 'mp3', mime: 'audio/mpeg' };
  if (ascii(buf, 0, 4) === 'fLaC') return { kind: 'audio', ext: 'flac', mime: 'audio/flac' };
  if (ascii(buf, 0, 6) === '#!AMR\n') return { kind: 'audio', ext: 'amr', mime: 'audio/amr' };
  if (ascii(buf, 0, 4) === '%PDF') return { kind: 'document', ext: 'pdf', mime: 'application/pdf' };
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04])) {
    // docx/xlsx/pptx/zip -> dibedakan secara kasar
    const head = buf.subarray(0, Math.min(buf.length, 2000)).toString('latin1');
    if (head.includes('word/')) return { kind: 'document', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    if (head.includes('xl/')) return { kind: 'document', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
    if (head.includes('ppt/')) return { kind: 'document', ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
    return { kind: 'document', ext: 'zip', mime: 'application/zip' };
  }
  // teks polos (txt/csv/json)
  const sample = buf.subarray(0, Math.min(buf.length, 2048));
  let printable = 0;
  for (const b of sample) if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127) || b >= 0xc2) printable++;
  if (printable / sample.length > 0.97) return { kind: 'document', ext: 'txt', mime: 'text/plain' };

  return { kind: 'unknown', ext: '', mime: 'application/octet-stream' };
}
