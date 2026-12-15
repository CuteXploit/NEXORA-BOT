import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { CATEGORIES } from '../config/constants.js';

const metaSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9]*( [a-z0-9]+)?$/, 'nama command: huruf kecil, maks 2 kata'),
  aliases: z.array(z.string().regex(/^[a-z][a-z0-9]*( [a-z0-9]+)?$/)).default([]),
  category: z.enum(CATEGORIES),
  description: z.string().min(3),
  usage: z.string().optional(),
  access: z.enum(['user', 'admin']).default('user'),
  cooldown: z.number().min(0).default(2), // detik
  feature: z.string().optional(), // kunci statistik/kuota (default: kata pertama nama)
  public: z.boolean().default(false), // tetap bisa dipakai saat maintenance/allowlist
  hidden: z.boolean().default(false), // tidak ditampilkan di menu
});

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith('.js') && e.name !== 'registry.js') out.push(p);
  }
  return out.sort();
}

export class CommandRegistry {
  constructor(commands, prefix) {
    this.commands = commands;
    this.prefix = prefix;
    this.map = new Map();
    for (const c of commands) {
      for (const key of [c.name, ...c.aliases]) {
        if (this.map.has(key)) throw new Error(`Command/alias ganda: "${key}" (${this.map.get(key).file} dan ${c.file})`);
        this.map.set(key, c);
      }
    }
  }

  byName(name) {
    return this.map.get(String(name).toLowerCase());
  }

  /** Mengurai "<prefix>nama arg..." menjadi command + argumen. Nama dua kata (mis. "ai global") diprioritaskan. */
  resolve(text) {
    const src = String(text ?? '').trim();
    if (!src.startsWith(this.prefix)) return null;
    const rest = src.slice(this.prefix.length).trim();
    const tokens = rest.split(/\s+/).filter(Boolean);
    if (!tokens.length) return { command: null, attempted: '' };
    const lower = tokens.map((t) => t.toLowerCase());
    let command = null;
    let used = 0;
    if (tokens.length >= 2 && this.map.has(`${lower[0]} ${lower[1]}`)) {
      command = this.map.get(`${lower[0]} ${lower[1]}`);
      used = 2;
    } else if (this.map.has(lower[0])) {
      command = this.map.get(lower[0]);
      used = 1;
    }
    if (!command) return { command: null, attempted: lower[0] };
    let raw = rest;
    for (let i = 0; i < used; i++) raw = raw.replace(/^\s*\S+/, '');
    return { command, args: tokens.slice(used), rawArgs: raw.trim() };
  }

  /** Pengaturan efektif: metadata dikalahkan oleh command_config di database (admin). */
  effective(command, repos) {
    const cfg = repos.commandConfig.get(command.name);
    return {
      enabled: cfg ? !!cfg.enabled : true,
      access: cfg?.access || command.access,
      cooldown: cfg?.cooldown ?? command.cooldown,
      dailyLimit: cfg?.daily_limit ?? null,
    };
  }

  featureOf(command) {
    return command.feature || command.name.split(' ')[0];
  }

  /** Daftar command per kategori; kategori ADMIN hanya untuk admin. */
  grouped({ isAdmin = false, repos = null, includeDisabled = false } = {}) {
    const out = [];
    for (const cat of CATEGORIES) {
      if (cat === 'ADMIN' && !isAdmin) continue;
      const items = this.commands
        .filter((c) => c.category === cat && !c.hidden)
        .filter((c) => includeDisabled || !repos || this.effective(c, repos).enabled)
        .map((c) => ({ ...c, _disabled: !!repos && !this.effective(c, repos).enabled }))
        .sort((a, b) => a.name.localeCompare(b.name));
      if (items.length) out.push({ category: cat, commands: items });
    }
    return out;
  }
}

export async function loadRegistry(dir, prefix = '.') {
  const commands = [];
  for (const file of walk(dir)) {
    const mod = await import(pathToFileURL(file).href);
    const def = mod.default;
    if (!def) throw new Error(`File command ${file} tidak punya export default`);
    if (typeof def.run !== 'function') throw new Error(`Command ${file}: run() wajib ada`);
    const parsed = metaSchema.safeParse(def);
    if (!parsed.success) {
      throw new Error(`Metadata command ${path.relative(dir, file)} tidak valid: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    }
    commands.push({ ...parsed.data, run: def.run, file: path.relative(dir, file) });
  }
  return new CommandRegistry(commands, prefix);
}
