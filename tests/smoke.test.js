import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { makeApp, cleanup, send, texts, lastText, USER, ADMIN } from './helpers.js';

describe('smoke: bot menyala dan membalas', () => {
  let app;
  beforeAll(async () => {
    app = await makeApp();
  });
  afterAll(() => cleanup(app));

  it('registry memuat semua command tanpa tabrakan', () => {
    expect(app.registry.commands.length).toBeGreaterThan(50);
  });

  it('.ping dibalas dan pengguna baru mendapat sambutan', async () => {
    await send(app, USER, '.ping');
    const t = texts(app);
    expect(t[0]).toMatch(/Halo/);
    expect(t.at(-1)).toMatch(/Pong/);
  });

  it('.calc menghitung', async () => {
    app.adapter.clear();
    await send(app, USER, '.calc 2+2*3');
    expect(lastText(app)).toMatch(/= \*8\*/);
  });
});
