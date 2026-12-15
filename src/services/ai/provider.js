import { HttpError, isRetryableStatus } from '../../utils/errors.js';

/** Klien untuk endpoint /chat/completions yang kompatibel OpenAI (OpenAI, OpenRouter, Groq, Ollama, dll). */
export class OpenAICompatibleProvider {
  constructor({ baseUrl, apiKey, model, timeoutMs = 45000, fetchImpl = globalThis.fetch }) {
    this.baseUrl = String(baseUrl).replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.model = model;
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  async complete({ messages, maxTokens = 700, temperature = 0.6 }) {
    let res;
    try {
      res = await this.fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) },
        body: JSON.stringify({ model: this.model, messages, max_tokens: maxTokens, temperature }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new HttpError(`Jaringan ke provider AI gagal: ${err.message}`, { retryable: true });
    }
    const raw = await res.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch {
      /* bukan JSON */
    }
    if (!res.ok) {
      const retryAfter = Number(res.headers.get('retry-after')) * 1000 || 0;
      throw new HttpError(`Provider AI ${res.status}: ${data?.error?.message || raw.slice(0, 200)}`, {
        status: res.status,
        retryable: isRetryableStatus(res.status),
        retryAfterMs: retryAfter,
      });
    }
    const content = data?.choices?.[0]?.message?.content;
    const text = Array.isArray(content) ? content.map((p) => p?.text ?? '').join('') : String(content ?? '');
    if (!text.trim()) throw new HttpError('Provider AI mengembalikan jawaban kosong', { retryable: true });
    return { text: text.trim(), usage: { in: data?.usage?.prompt_tokens ?? 0, out: data?.usage?.completion_tokens ?? 0 } };
  }
}
