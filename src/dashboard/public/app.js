// Dashboard WhatsApp. Semua teks dari server dirender dengan textContent (tanpa innerHTML),
// jadi isi pesan pengguna tidak bisa menyisipkan HTML/skrip.
const $ = (id) => document.getElementById(id);
const API = '/dashboard/api';

let state = null;
let clockOffset = 0; // serverTime - waktu lokal, agar hitung mundur QR akurat
let busy = false;
let timer = null;

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    credentials: 'same-origin',
    headers: method === 'POST' ? { 'Content-Type': 'application/json', 'X-Requested-With': 'dashboard' } : {},
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* bukan JSON */ }
  return { status: res.status, ok: res.ok, data };
}

const fmtTime = (t) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtUptime = (s) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}h ${h}j` : h ? `${h}j ${m}m` : `${m} menit`;
};

function showLogin(msg) {
  $('loginView').hidden = false;
  $('appView').hidden = true;
  $('signout').hidden = true;
  setPill('disconnected');
  if (msg) { $('loginErr').textContent = msg; $('loginErr').hidden = false; }
}

function setPill(status) {
  const p = $('pill');
  const map = {
    connected: ['pill pill-on', 'Connected'],
    connecting: ['pill pill-busy', 'Connecting'],
    disconnected: ['pill pill-off', 'Disconnected'],
  };
  const [cls, label] = map[status] ?? map.disconnected;
  p.className = cls;
  p.textContent = label;
}

function fillList(ul, items, render) {
  ul.replaceChildren();
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Belum ada.';
    ul.append(li);
    return;
  }
  for (const it of items) ul.append(render(it));
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function qrMessage(title, sub, spinner) {
  const box = $('qrIdle');
  box.replaceChildren();
  if (spinner) box.append(el('div', 'spin'));
  box.append(el('b', null, title), document.createTextNode(sub));
}

/** Hitung mundur + penyembunyian QR kedaluwarsa dijalankan lokal, tanpa menunggu polling berikutnya. */
function paintQr() {
  if (!state) return;
  const s = state;
  const now = Date.now() + clockOffset;
  const alive = s.qr && s.qr.expiresAt > now;
  $('qrImg').hidden = !alive;
  $('qrBar').hidden = !alive;
  $('qrIdle').hidden = !!alive;
  if (alive) {
    if ($('qrImg').dataset.src !== s.qr.dataUrl) { $('qrImg').src = s.qr.dataUrl; $('qrImg').dataset.src = s.qr.dataUrl; }
    const total = s.qr.ttl || 20000;
    $('qrFill').style.width = `${Math.max(0, Math.min(100, ((s.qr.expiresAt - now) / total) * 100))}%`;
    $('hint').textContent = 'Pindai QR ini dari WhatsApp di HP Anda.';
    return;
  }
  $('qrImg').removeAttribute('src');
  delete $('qrImg').dataset.src;
  if (s.status === 'connected') {
    qrMessage('Terhubung ✓', 'WhatsApp siap menerima pesan.', false);
    $('hint').textContent = s.me?.number ? `Kirim pesan ke +${s.me.number} dari WhatsApp lain.` : '';
  } else if (s.reconnect) {
    qrMessage('Menyambung ulang…', 'Koneksi terputus, mencoba lagi otomatis.', true);
    $('hint').textContent = '';
  } else if (s.status === 'connecting') {
    const expired = s.qrState === 'expired' || (s.qr && s.qr.expiresAt <= now);
    qrMessage(expired ? 'QR kedaluwarsa' : 'Menyiapkan QR…', expired ? 'Membuat QR baru otomatis…' : 'Mohon tunggu sebentar.', true);
    $('hint').textContent = '';
  } else {
    qrMessage('Belum terhubung', s.hasSession ? 'Ada sesi tersimpan. Klik Hubungkan untuk menyambung.' : 'Klik “Hubungkan WhatsApp” untuk menampilkan QR.', false);
    $('hint').textContent = '';
  }
}

function render() {
  const s = state;
  $('loginView').hidden = true;
  $('appView').hidden = false;
  $('signout').hidden = false;
  $('botName').textContent = s.bot ? `${s.bot} · Dashboard` : 'Dashboard WhatsApp';
  setPill(s.status);

  const supported = s.supported !== false;
  $('notWeb').hidden = supported;
  $('btnConnect').disabled = busy || !supported || s.status !== 'disconnected';
  $('btnDisconnect').disabled = busy || !supported || s.status === 'disconnected';
  $('btnLogout').disabled = busy || !supported || (s.status === 'disconnected' && !s.hasSession);

  $('errLine').hidden = !s.lastError || s.status === 'connected';
  $('errLine').textContent = s.lastError || '';

  $('infoNumber').textContent = s.me?.number ? `+${s.me.number}` : '—';
  $('infoName').textContent = s.me?.name || '—';
  $('infoAdapter').textContent = s.adapter || '—';
  $('infoUptime').textContent = s.uptimeSec != null ? fmtUptime(s.uptimeSec) : '—';
  $('infoCounts').textContent = s.counts ? `${s.counts.users} / ${s.counts.messages}` : '—';

  fillList($('activity'), [...(s.activity || [])].reverse(), (a) => {
    const li = el('li', `lvl-${a.level}`);
    li.append(el('time', null, fmtTime(a.at)), el('span', 'txt', a.text));
    return li;
  });
  fillList($('messages'), s.messages || [], (m) => {
    const li = el('li');
    li.append(el('span', `tag ${m.direction === 'in' ? 'tag-in' : 'tag-out'}`, m.direction === 'in' ? 'Masuk' : 'Keluar'));
    const body = el('div', 'txt');
    body.append(el('div', null, m.text || `[${m.type}]`), el('div', 'who', `${m.who} · ${fmtTime(m.at)}`));
    li.append(body);
    return li;
  });
  paintQr();
}

async function refresh() {
  const r = await api('/state');
  if (r.status === 401) { state = null; showLogin(); return; }
  if (!r.ok || !r.data) return;
  state = r.data;
  clockOffset = state.serverTime - Date.now();
  render();
}

function schedule() {
  clearTimeout(timer);
  if (!state) return; // belum login: tidak perlu polling
  const fast = !state || state.status !== 'connected';
  timer = setTimeout(async () => { await refresh().catch(() => {}); schedule(); }, fast ? 1500 : 4000);
}

async function act(name, confirmText) {
  if (confirmText && !window.confirm(confirmText)) return;
  busy = true;
  if (state) render();
  const r = await api(`/${name}`, { method: 'POST' });
  busy = false;
  if (r.status === 401) return showLogin();
  if (!r.ok) window.alert(r.data?.message || 'Aksi gagal.');
  await refresh();
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginErr').hidden = true;
  const r = await api('/login', { method: 'POST', body: { token: $('token').value } });
  $('token').value = '';
  if (!r.ok) return showLogin(r.status === 429 ? 'Terlalu banyak percobaan. Coba lagi sebentar.' : 'Token salah.');
  await refresh();
  schedule();
});
$('signout').addEventListener('click', async () => { await api('/signout', { method: 'POST' }); state = null; showLogin(); });
$('btnConnect').addEventListener('click', () => act('connect'));
$('btnDisconnect').addEventListener('click', () => act('disconnect'));
$('btnLogout').addEventListener('click', () => act('logout', 'Logout akan menghapus sesi WhatsApp di bot ini. Anda perlu memindai QR lagi untuk menghubungkan. Lanjutkan?'));

setInterval(paintQr, 250);
refresh().then(schedule);
