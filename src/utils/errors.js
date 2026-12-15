/** Error yang pesannya aman ditampilkan langsung ke pengguna WhatsApp. */
export class UserError extends Error {
  constructor(message, { code = 'user_error' } = {}) {
    super(message);
    this.name = 'UserError';
    this.code = code;
  }
}

/** Error dari panggilan HTTP eksternal (Meta, AI, dsb). */
export class HttpError extends Error {
  constructor(message, { status = 0, code = null, retryable = false, retryAfterMs = 0, body = null } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
    this.body = body;
  }
}

export function isRetryableStatus(status) {
  return status === 429 || status === 408 || (status >= 500 && status <= 599);
}
