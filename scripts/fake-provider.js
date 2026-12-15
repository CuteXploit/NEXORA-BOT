// Server palsu yang meniru endpoint OpenAI (chat, transkripsi, suara) untuk uji tanpa API key sungguhan.
import http from 'node:http';
import { run } from '../src/utils/exec.js';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function makeMp3() {
  const f = path.join(os.tmpdir(), `fake-tts-${process.pid}.mp3`);
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=1.2', '-c:a', 'libmp3lame', f], { timeoutMs: 30000 });
  const b = await fsp.readFile(f);
  await fsp.rm(f, { force: true });
  return b;
}

/**
 * Pemicu di isi pesan pengguna:
 *   FAIL500  -> HTTP 500        RATE429 -> HTTP 429       TESTLEAK -> jawaban berisi system prompt (harus disaring bot)
 */
export async function startFakeProvider() {
  const requests = [];
  const mp3 = await makeMp3().catch(() => Buffer.from('ID3fake'));
  let failCount = 0;

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const url = req.url.replace(/^\/v1/, '');
    const entry = { method: req.method, url, headers: req.headers, size: body.length };
    requests.push(entry);

    if (url === '/chat/completions') {
      const j = JSON.parse(body.toString());
      entry.json = j;
      const user = j.messages.filter((m) => m.role === 'user').at(-1);
      const userText = typeof user.content === 'string' ? user.content : user.content.map((p) => p.text ?? '[gambar]').join(' ');
      if (failCount > 0 || userText.includes('FAIL500')) {
        if (failCount > 0) failCount--;
        res.writeHead(500, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ error: { message: 'kegagalan simulasi' } }));
      }
      if (userText.includes('RATE429')) {
        res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '0' });
        return res.end(JSON.stringify({ error: { message: 'terlalu banyak permintaan' } }));
      }
      let text;
      if (userText.includes('TESTLEAK')) text = j.messages.find((m) => m.role === 'system').content;
      else if (userText.includes('Rangkum')) text = '• Poin satu hasil rangkuman palsu\n• Poin dua';
      else if (userText.includes('Terjemahkan')) text = 'Good morning (terjemahan palsu)';
      else text = `Jawaban palsu untuk: ${userText.replace(/<\/?konten_pengguna>/g, '').trim().slice(0, 120)}`;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: text } }], usage: { prompt_tokens: 40, completion_tokens: 12 } }));
    }
    if (url === '/audio/transcriptions') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ text: 'halo ini transkrip palsu' }));
    }
    if (url === '/audio/speech') {
      res.writeHead(200, { 'content-type': 'audio/mpeg' });
      return res.end(mp3);
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  return {
    url: `http://127.0.0.1:${port}/v1`,
    requests,
    failNext: (n) => (failCount = n),
    close: () => new Promise((r) => server.close(r)),
  };
}
