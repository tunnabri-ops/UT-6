'use strict';
/*
 * UT-6 core: sixteen everyday micro-tools as pure functions.
 * The same file runs in Node (require) and in the browser (window.UT6),
 * so the CLI, the MCP server and the web studio all share one engine.
 * Zero dependencies. Nothing here touches the network or the disk.
 */

/* ---------------- units ---------------- */

const UNITS = {
  length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344, nmi: 1852 },
  mass: { mg: 0.000001, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237, st: 6.35029318 },
  volume: { ml: 0.001, l: 1, m3: 1000, tsp: 0.00492892159375, tbsp: 0.01478676478125, cup: 0.2365882365, floz: 0.0295735295625, gal: 3.785411784 },
  area: { cm2: 0.0001, m2: 1, ha: 10000, km2: 1e6, ft2: 0.09290304, acre: 4046.8564224 },
  speed: { 'm/s': 1, 'km/h': 1000 / 3600, mph: 0.44704, kn: 1852 / 3600 },
  time: { ms: 0.001, s: 1, min: 60, h: 3600, day: 86400, week: 604800, year: 31557600 },
  data: { b: 1, kb: 1000, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824, tib: 1099511627776 },
};

function unitCategory(unit) {
  for (const [cat, table] of Object.entries(UNITS)) {
    if (Object.prototype.hasOwnProperty.call(table, unit)) return cat;
  }
  return null;
}

function convertUnit(value, from, to) {
  if (!Number.isFinite(value)) throw new Error('value must be a finite number');
  const temps = ['c', 'f', 'k'];
  if (temps.includes(from) || temps.includes(to)) {
    if (!temps.includes(from) || !temps.includes(to)) {
      throw new Error('temperature only converts between c, f and k');
    }
    const celsius = from === 'c' ? value : from === 'f' ? (value - 32) * 5 / 9 : value - 273.15;
    const result = to === 'c' ? celsius : to === 'f' ? celsius * 9 / 5 + 32 : celsius + 273.15;
    return { value, from, to, result, category: 'temperature' };
  }
  const catFrom = unitCategory(from);
  const catTo = unitCategory(to);
  if (!catFrom) throw new Error('unknown unit: ' + from);
  if (!catTo) throw new Error('unknown unit: ' + to);
  if (catFrom !== catTo) throw new Error(`cannot convert ${catFrom} (${from}) to ${catTo} (${to})`);
  const result = value * UNITS[catFrom][from] / UNITS[catFrom][to];
  return { value, from, to, result, category: catFrom };
}

/* ---------------- passwords ---------------- */

function randomInt(maxExclusive) {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  if (cryptoObj && cryptoObj.getRandomValues) {
    const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
    const buf = new Uint32Array(1);
    let x;
    do { cryptoObj.getRandomValues(buf); x = buf[0]; } while (x >= limit);
    return x % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

const PW_SETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digits: '23456789',
  symbols: '!@#$%^&*()-_=+[]{}<>?',
};

function generatePassword(options) {
  const opts = Object.assign({ length: 20, lower: true, upper: true, digits: true, symbols: true }, options || {});
  const length = Math.max(4, Math.min(256, Math.floor(opts.length) || 20));
  const sets = Object.keys(PW_SETS).filter((k) => opts[k]);
  if (!sets.length) throw new Error('enable at least one character set');
  const pool = sets.map((k) => PW_SETS[k]).join('');
  const chars = sets.map((k) => PW_SETS[k][randomInt(PW_SETS[k].length)]);
  while (chars.length < length) chars.push(pool[randomInt(pool.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  const password = chars.slice(0, length).join('');
  return { password, length, poolSize: pool.length, entropyBits: Math.round(length * Math.log2(pool.length) * 10) / 10 };
}

function passwordStrength(password) {
  if (typeof password !== 'string' || !password) throw new Error('password must be a non-empty string');
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^A-Za-z0-9]/.test(password)) pool += 33;
  const entropyBits = Math.round(password.length * Math.log2(pool || 1) * 10) / 10;
  const warnings = [];
  if (password.length < 12) warnings.push('shorter than 12 characters');
  if (/^(.)\1+$/.test(password)) warnings.push('all characters are the same');
  if (/(012|123|234|345|456|567|678|789|abc|bcd|cde|qwerty|password|letmein)/i.test(password)) {
    warnings.push('contains a common sequence or word');
  }
  if (/^\d+$/.test(password)) warnings.push('digits only');
  const guessesPerSecond = 1e10; // offline fast-hash attacker, stated in the output
  const seconds = Math.pow(2, entropyBits) / 2 / guessesPerSecond;
  // A common word or sequence is guessed long before brute force reaches it,
  // so it caps the label no matter what the raw entropy says.
  const hasCommonPattern = warnings.some((w) => w.includes('common sequence'));
  const label = hasCommonPattern || entropyBits < 40 ? 'weak'
    : entropyBits < 65 ? 'fair' : entropyBits < 90 ? 'strong' : 'excellent';
  return { length: password.length, poolSize: pool, entropyBits, label, warnings,
    crackTimeAt10BillionPerSecond: humanDuration(seconds) };
}

function humanDuration(seconds) {
  if (!Number.isFinite(seconds)) return 'effectively forever';
  if (seconds < 1) return 'under a second';
  const units = [['year', 31557600], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
  for (const [name, size] of units) {
    if (seconds >= size) {
      const n = seconds / size;
      const shown = n >= 1000 ? n.toExponential(2) : String(Math.round(n * 10) / 10);
      return shown + ' ' + name + (n === 1 ? '' : 's');
    }
  }
  return 'under a second';
}

/* ---------------- JSON / CSV / tables ---------------- */

function jsonTool(text, mode) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('invalid JSON: ' + e.message); }
  if (mode === 'minify') return { output: JSON.stringify(data) };
  if (mode === 'validate') return { valid: true, type: Array.isArray(data) ? 'array' : typeof data,
    keys: data && typeof data === 'object' ? Object.keys(data).length : 0 };
  return { output: JSON.stringify(data, null, 2) };
}

function jsonPath(text, path) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('invalid JSON: ' + e.message); }
  const parts = String(path || '').replace(/^\$\.?/, '').split('.').filter(Boolean)
    .flatMap((p) => p.split(/\[(\d+)\]/).filter((s) => s !== ''));
  let cur = data;
  for (const part of parts) {
    if (cur === null || typeof cur !== 'object' || !(part in cur)) {
      throw new Error('path not found at: ' + part);
    }
    cur = cur[part];
  }
  return { path, value: cur };
}

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  const s = String(text).replace(/\r\n/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

function csvToJson(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('empty CSV');
  const header = rows[0];
  const records = rows.slice(1).map((r) => {
    const obj = {};
    header.forEach((h, i) => { obj[h] = r[i] === undefined ? '' : r[i]; });
    return obj;
  });
  return { header, count: records.length, records };
}

function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function jsonToCsv(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('invalid JSON: ' + e.message); }
  if (!Array.isArray(data) || !data.length || typeof data[0] !== 'object') {
    throw new Error('expected a non-empty JSON array of objects');
  }
  const header = [...new Set(data.flatMap((r) => Object.keys(r)))];
  const lines = [header.map(csvEscape).join(',')];
  for (const r of data) lines.push(header.map((h) => csvEscape(r[h])).join(','));
  return { header, count: data.length, csv: lines.join('\n') };
}

function markdownTable(text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('empty input');
  const width = Math.max(...rows.map((r) => r.length));
  const norm = rows.map((r) => Array.from({ length: width }, (_, i) => (r[i] || '').replace(/\|/g, '\\|')));
  const lines = ['| ' + norm[0].join(' | ') + ' |', '| ' + Array(width).fill('---').join(' | ') + ' |'];
  for (const r of norm.slice(1)) lines.push('| ' + r.join(' | ') + ' |');
  return { markdown: lines.join('\n'), rows: norm.length - 1, columns: width };
}

/* ---------------- text ---------------- */

function textStats(text) {
  const s = String(text || '');
  const words = s.trim() ? s.trim().split(/\s+/).length : 0;
  const sentences = (s.match(/[^.!?]+[.!?]+/g) || []).length;
  return {
    characters: s.length,
    charactersNoSpaces: s.replace(/\s/g, '').length,
    words,
    lines: s ? s.split('\n').length : 0,
    sentences,
    readingMinutes: Math.round(words / 200 * 100) / 100,
    speakingMinutes: Math.round(words / 130 * 100) / 100,
  };
}

function slugify(text) {
  return String(text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function caseConvert(text, mode) {
  const s = String(text || '');
  const words = s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
  switch (mode) {
    case 'upper': return s.toUpperCase();
    case 'lower': return s.toLowerCase();
    case 'title': return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    case 'sentence': return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    case 'camel': return words.map((w, i) => i === 0 ? w.toLowerCase()
      : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    case 'pascal': return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    case 'snake': return words.map((w) => w.toLowerCase()).join('_');
    case 'kebab': return words.map((w) => w.toLowerCase()).join('-');
    case 'constant': return words.map((w) => w.toUpperCase()).join('_');
    case 'slug': return slugify(s);
    default: throw new Error('unknown case mode: ' + mode);
  }
}

function diffLines(a, b) {
  const A = String(a || '').split('\n');
  const B = String(b || '').split('\n');
  const dp = Array.from({ length: A.length + 1 }, () => new Uint32Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) {
    for (let j = B.length - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0, added = 0, removed = 0, same = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { out.push('  ' + A[i]); i++; j++; same++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push('- ' + A[i]); i++; removed++; }
    else { out.push('+ ' + B[j]); j++; added++; }
  }
  while (i < A.length) { out.push('- ' + A[i++]); removed++; }
  while (j < B.length) { out.push('+ ' + B[j++]); added++; }
  return { diff: out.join('\n'), added, removed, unchanged: same };
}

/* ---------------- colour ---------------- */

function parseColor(input) {
  const s = String(input || '').trim().toLowerCase();
  let m = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m) {
    let hex = m[1];
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
  }
  m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+\s*)?\)$/);
  if (m) return { r: +m[1], g: +m[2], b: +m[3] };
  m = s.match(/^hsla?\(\s*([\d.]+)\s*,\s*([\d.]+)%\s*,\s*([\d.]+)%\s*(?:,\s*[\d.]+\s*)?\)$/);
  if (m) return hslToRgb(+m[1], +m[2] / 100, +m[3] / 100);
  throw new Error('unrecognised colour: ' + input + ' (use #rrggbb, rgb(r,g,b) or hsl(h,s%,l%))');
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (p, q, t) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return { r: Math.round(f(p, q, h + 1 / 3) * 255), g: Math.round(f(p, q, h) * 255), b: Math.round(f(p, q, h - 1 / 3) * 255) };
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function colorTool(input, against) {
  const { r, g, b } = parseColor(input);
  const hex = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  const hsl = rgbToHsl(r, g, b);
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const other = parseColor(against || '#ffffff');
  const ratio = (Math.max(lum({ r, g, b }), lum(other)) + 0.05) / (Math.min(lum({ r, g, b }), lum(other)) + 0.05);
  return {
    hex, rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
    contrastAgainst: against || '#ffffff',
    contrastRatio: Math.round(ratio * 100) / 100,
    wcagAA: ratio >= 4.5, wcagAALarge: ratio >= 3, wcagAAA: ratio >= 7,
  };
}

/* ---------------- time ---------------- */

function epochTool(value) {
  let ms;
  if (typeof value === 'number' || /^\d{10,13}$/.test(String(value).trim())) {
    const n = Number(value);
    ms = String(Math.floor(Math.abs(n))).length <= 10 ? n * 1000 : n;
  } else {
    ms = Date.parse(value);
    if (Number.isNaN(ms)) throw new Error('cannot parse date/epoch: ' + value);
  }
  const d = new Date(ms);
  return {
    epochSeconds: Math.floor(ms / 1000),
    epochMillis: ms,
    iso: d.toISOString(),
    utc: d.toUTCString(),
    dhaka: d.toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' }) + ' (Asia/Dhaka)',
    relative: relativeTime(ms),
  };
}

function relativeTime(ms, now) {
  const diff = (now === undefined ? Date.now() : now) - ms;
  const abs = Math.abs(diff);
  const units = [['year', 31557600000], ['month', 2629800000], ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]];
  for (const [name, size] of units) {
    if (abs >= size) {
      const n = Math.floor(abs / size);
      return diff >= 0 ? `${n} ${name}${n === 1 ? '' : 's'} ago` : `in ${n} ${name}${n === 1 ? '' : 's'}`;
    }
  }
  return 'just now';
}

/* ---------------- encoding + hashing ---------------- */

function toBytes(text) {
  if (typeof Buffer !== 'undefined') return Buffer.from(String(text), 'utf8');
  return new TextEncoder().encode(String(text));
}
function fromBytes(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('utf8');
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function encodeTool(text, format) {
  const bytes = toBytes(text);
  switch (format) {
    case 'base64': return { output: typeof Buffer !== 'undefined'
      ? Buffer.from(bytes).toString('base64')
      : btoa(String.fromCharCode(...bytes)) };
    case 'hex': return { output: [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('') };
    case 'url': return { output: encodeURIComponent(String(text)) };
    default: throw new Error('unknown format: ' + format + ' (base64, hex, url)');
  }
}

function decodeTool(text, format) {
  const s = String(text).trim();
  switch (format) {
    case 'base64': {
      if (!/^[A-Za-z0-9+/=_-]+$/.test(s)) throw new Error('not valid base64');
      const norm = s.replace(/-/g, '+').replace(/_/g, '/');
      const bytes = typeof Buffer !== 'undefined'
        ? Buffer.from(norm, 'base64')
        : Uint8Array.from(atob(norm), (c) => c.charCodeAt(0));
      return { output: fromBytes(bytes) };
    }
    case 'hex': {
      if (!/^([0-9a-fA-F]{2})+$/.test(s)) throw new Error('not valid hex');
      const bytes = s.match(/../g).map((h) => parseInt(h, 16));
      return { output: fromBytes(bytes) };
    }
    case 'url': return { output: decodeURIComponent(s) };
    default: throw new Error('unknown format: ' + format + ' (base64, hex, url)');
  }
}

// Compact synchronous SHA-256 (FIPS 180-4), so hashing works offline in
// both Node and the browser without async SubtleCrypto.
function sha256Hex(text) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bytes = [...toBytes(text)];
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(Math.floor(bitLen / Math.pow(2, i * 8)) & 0xff);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let block = 0; block < bytes.length; block += 64) {
    const w = new Array(64);
    for (let i = 0; i < 16; i++) {
      w[i] = (bytes[block + i * 4] << 24) | (bytes[block + i * 4 + 1] << 16) |
             (bytes[block + i * 4 + 2] << 8) | bytes[block + i * 4 + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h = h.map((v, i) => (v + [a, b, c, d, e, f, g, hh][i]) | 0);
  }
  return h.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

function jwtDecode(token) {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 3) throw new Error('a JWT has three dot-separated parts');
  const decodePart = (p) => {
    const norm = p.replace(/-/g, '+').replace(/_/g, '/');
    const padded = norm + '='.repeat((4 - norm.length % 4) % 4);
    const bytes = typeof Buffer !== 'undefined'
      ? Buffer.from(padded, 'base64')
      : Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return JSON.parse(fromBytes(bytes));
  };
  const header = decodePart(parts[0]);
  const payload = decodePart(parts[1]);
  const out = { header, payload, signaturePresent: parts[2].length > 0,
    note: 'decoded only — the signature is NOT verified' };
  if (payload.exp) {
    out.expiresAt = new Date(payload.exp * 1000).toISOString();
    out.expired = payload.exp * 1000 < Date.now();
  }
  if (payload.iat) out.issuedAt = new Date(payload.iat * 1000).toISOString();
  return out;
}

/* ---------------- cron ---------------- */

const CRON_FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'day of week', min: 0, max: 7 },
];

function parseCronField(text, field) {
  const values = new Set();
  for (const part of text.split(',')) {
    const [range, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) throw new Error(`bad step in ${field.name}: ${part}`);
    let lo, hi;
    if (range === '*') { lo = field.min; hi = field.max; }
    else if (range.includes('-')) {
      [lo, hi] = range.split('-').map(Number);
    } else { lo = hi = Number(range); }
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < field.min || hi > field.max || lo > hi) {
      throw new Error(`value out of range in ${field.name}: ${part} (allowed ${field.min}-${field.max})`);
    }
    for (let v = lo; v <= hi; v += step) values.add(field.name === 'day of week' && v === 7 ? 0 : v);
  }
  return values;
}

function parseCron(expr) {
  const parts = String(expr || '').trim().split(/\s+/);
  if (parts.length !== 5) throw new Error('cron expression needs 5 fields: minute hour day-of-month month day-of-week');
  return parts.map((p, i) => parseCronField(p, CRON_FIELDS[i]));
}

function cronMatches(sets, date) {
  const domRestricted = sets[2].size < 31;
  const dowRestricted = sets[4].size < 7;
  const domOk = sets[2].has(date.getDate());
  const dowOk = sets[4].has(date.getDay());
  // Standard cron: when both day fields are restricted, either may match.
  const dayOk = domRestricted && dowRestricted ? (domOk || dowOk) : (domOk && dowOk);
  return sets[0].has(date.getMinutes()) && sets[1].has(date.getHours()) &&
    sets[3].has(date.getMonth() + 1) && dayOk;
}

function cronTool(expr, fromIso, count) {
  const sets = parseCron(expr);
  const from = fromIso ? new Date(fromIso) : new Date();
  if (Number.isNaN(from.getTime())) throw new Error('bad start date: ' + fromIso);
  const wanted = Math.max(1, Math.min(50, count || 5));
  const next = [];
  const cursor = new Date(from.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  const limit = 366 * 24 * 60;
  for (let i = 0; i < limit && next.length < wanted; i++) {
    if (cronMatches(sets, cursor)) next.push(cursor.toISOString());
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  if (!next.length) throw new Error('no run time found within a year — check the expression');
  const describe = (set, field) => set.size === (field.max - field.min + 1) || (field.name === 'day of week' && set.size === 7)
    ? 'every ' + field.name
    : field.name + ' ' + [...set].sort((a, b) => a - b).join(', ');
  return {
    expression: expr,
    meaning: sets.map((s, i) => describe(s, CRON_FIELDS[i])).join('; '),
    nextRunsUtc: next,
    note: 'next runs are computed in the local timezone of the machine running UT-6, shown in UTC',
  };
}

/* ---------------- regex ---------------- */

function regexTool(pattern, flags, text) {
  const flagSet = new Set(String(flags || 'g').split(''));
  for (const f of flagSet) if (!'gimsuy'.includes(f)) throw new Error('unknown regex flag: ' + f);
  flagSet.add('g');
  let re;
  try { re = new RegExp(pattern, [...flagSet].join('')); }
  catch (e) { throw new Error('invalid regex: ' + e.message); }
  const matches = [];
  let m;
  const s = String(text || '');
  while ((m = re.exec(s)) !== null && matches.length < 200) {
    matches.push({ match: m[0], index: m.index, groups: m.slice(1) });
    if (m[0] === '') re.lastIndex++;
  }
  return { pattern, flags: [...flagSet].join(''), count: matches.length, matches };
}

/* ---------------- money maths ---------------- */

function loanTool(principal, annualRatePercent, months) {
  if (!(principal > 0) || !(months > 0) || annualRatePercent < 0) {
    throw new Error('principal and months must be positive, rate cannot be negative');
  }
  const r = annualRatePercent / 100 / 12;
  const payment = r === 0 ? principal / months
    : principal * r / (1 - Math.pow(1 + r, -months));
  const round2 = (n) => Math.round(n * 100) / 100;
  return {
    monthlyPayment: round2(payment),
    totalPaid: round2(payment * months),
    totalInterest: round2(payment * months - principal),
    principal, annualRatePercent, months,
  };
}

function percentTool(mode, a, b) {
  const round2 = (n) => Math.round(n * 100) / 100;
  switch (mode) {
    case 'of': return { result: round2(a / 100 * b), meaning: `${a}% of ${b}` };
    case 'change':
      if (a === 0) throw new Error('cannot compute change from zero');
      return { result: round2((b - a) / Math.abs(a) * 100), meaning: `percent change from ${a} to ${b}` };
    case 'tip': return { tip: round2(a * b / 100), total: round2(a + a * b / 100), meaning: `${b}% tip on ${a}` };
    case 'discount': return { saved: round2(a * b / 100), finalPrice: round2(a - a * b / 100), meaning: `${b}% off ${a}` };
    default: throw new Error('unknown percent mode: ' + mode + ' (of, change, tip, discount)');
  }
}

/* ---------------- ids, network, misc ---------------- */

function uuidTool(count) {
  const n = Math.max(1, Math.min(100, count || 1));
  const uuids = [];
  for (let i = 0; i < n; i++) {
    const bytes = new Uint8Array(16);
    if (globalThis.crypto && globalThis.crypto.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let j = 0; j < 16; j++) bytes[j] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    uuids.push(`${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`);
  }
  return { uuids };
}

function isUuid(s) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(s || ''));
}

function subnetTool(cidr) {
  const m = String(cidr || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!m) throw new Error('expected CIDR like 192.168.1.0/24');
  const octets = m.slice(1, 5).map(Number);
  const prefix = Number(m[5]);
  if (octets.some((o) => o > 255) || prefix > 32) throw new Error('octet or prefix out of range');
  const ip = octets.reduce((acc, o) => acc * 256 + o, 0);
  const size = Math.pow(2, 32 - prefix);
  const network = Math.floor(ip / size) * size;
  const broadcast = network + size - 1;
  const fmt = (n) => [24, 16, 8, 0].map((shift) => Math.floor(n / Math.pow(2, shift)) % 256).join('.');
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return {
    cidr, network: fmt(network), broadcast: fmt(broadcast),
    netmask: fmt(mask), prefix,
    totalAddresses: size,
    usableHosts: prefix >= 31 ? size : size - 2,
    firstHost: prefix >= 31 ? fmt(network) : fmt(network + 1),
    lastHost: prefix >= 31 ? fmt(broadcast) : fmt(broadcast - 1),
    isPrivate: octets[0] === 10 || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168),
  };
}

function aspectTool(width, height, targetWidth, targetHeight) {
  if (!(width > 0) || !(height > 0)) throw new Error('width and height must be positive');
  const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);
  const g = gcd(Math.round(width), Math.round(height));
  const out = {
    ratio: `${Math.round(width) / g}:${Math.round(height) / g}`,
    decimal: Math.round(width / height * 1000) / 1000,
    megapixels: Math.round(width * height / 1e6 * 100) / 100,
  };
  if (targetWidth > 0) out.scaledHeight = Math.round(height * targetWidth / width);
  if (targetHeight > 0) out.scaledWidth = Math.round(width * targetHeight / height);
  return out;
}

const ROMAN_TABLE = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];

function toRoman(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw new Error('roman numerals cover 1-3999');
  let out = '';
  for (const [value, symbol] of ROMAN_TABLE) while (n >= value) { out += symbol; n -= value; }
  return out;
}

function fromRoman(s) {
  const text = String(s || '').toUpperCase();
  if (!/^(M{0,3})(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(text) || !text) {
    throw new Error('not a valid roman numeral: ' + s);
  }
  let n = 0, rest = text;
  for (const [value, symbol] of ROMAN_TABLE) {
    while (rest.startsWith(symbol)) { n += value; rest = rest.slice(symbol.length); }
  }
  return n;
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function numberWords(n) {
  if (!Number.isInteger(n) || Math.abs(n) > 999999999) throw new Error('whole numbers up to 999,999,999 only');
  if (n < 0) return 'minus ' + numberWords(-n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + numberWords(n % 100) : '');
  if (n < 1000000) return numberWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + numberWords(n % 1000) : '');
  return numberWords(Math.floor(n / 1000000)) + ' million' + (n % 1000000 ? ' ' + numberWords(n % 1000000) : '');
}

/* ---------------- registry ---------------- */

const TOOLS = [
  { id: 'units', name: 'Unit converter', category: 'convert',
    description: 'Length, mass, volume, area, speed, time, data and temperature.',
    example: { value: 100, from: 'km', to: 'mi' },
    run: (a) => convertUnit(Number(a.value), String(a.from), String(a.to)) },
  { id: 'password', name: 'Password generator', category: 'security',
    description: 'Cryptographically random password from the sets you enable.',
    example: { length: 20, symbols: true },
    run: (a) => generatePassword(a) },
  { id: 'password-strength', name: 'Password strength', category: 'security',
    description: 'Entropy estimate, warnings and offline crack-time at 10B guesses/s.',
    example: { password: 'correct horse battery staple' },
    run: (a) => passwordStrength(String(a.password || '')) },
  { id: 'json', name: 'JSON formatter', category: 'data',
    description: 'Pretty-print, minify or validate JSON.',
    example: { text: '{"a":1,"b":[2,3]}', mode: 'format' },
    run: (a) => jsonTool(String(a.text || ''), a.mode || 'format') },
  { id: 'json-path', name: 'JSON path lookup', category: 'data',
    description: 'Pull one value out of JSON with a dotted path like users[0].name.',
    example: { text: '{"users":[{"name":"Ada"}]}', path: 'users[0].name' },
    run: (a) => jsonPath(String(a.text || ''), String(a.path || '')) },
  { id: 'csv-json', name: 'CSV to JSON', category: 'data',
    description: 'Header-row CSV (quoted fields supported) to records.',
    example: { text: 'name,age\nAda,36\nBo,41' },
    run: (a) => csvToJson(String(a.text || '')) },
  { id: 'json-csv', name: 'JSON to CSV', category: 'data',
    description: 'Array of objects to CSV with proper quoting.',
    example: { text: '[{"name":"Ada","age":36}]' },
    run: (a) => jsonToCsv(String(a.text || '')) },
  { id: 'md-table', name: 'Markdown table', category: 'data',
    description: 'CSV text to a GitHub-flavoured Markdown table.',
    example: { text: 'Tool,Stars\nUT-6,0' },
    run: (a) => markdownTable(String(a.text || '')) },
  { id: 'text-stats', name: 'Text statistics', category: 'text',
    description: 'Words, characters, sentences, reading and speaking time.',
    example: { text: 'The quick brown fox jumps over the lazy dog.' },
    run: (a) => textStats(String(a.text || '')) },
  { id: 'case', name: 'Case converter', category: 'text',
    description: 'upper, lower, title, sentence, camel, pascal, snake, kebab, constant, slug.',
    example: { text: 'hello world example', mode: 'camel' },
    run: (a) => ({ output: caseConvert(String(a.text || ''), a.mode || 'camel') }) },
  { id: 'diff', name: 'Line diff', category: 'text',
    description: 'LCS line diff with added/removed counts.',
    example: { a: 'one\ntwo\nthree', b: 'one\n2\nthree\nfour' },
    run: (a) => diffLines(String(a.a || ''), String(a.b || '')) },
  { id: 'color', name: 'Colour converter', category: 'design',
    description: 'hex/rgb/hsl conversion plus WCAG contrast against a second colour.',
    example: { color: '#2563eb', against: '#ffffff' },
    run: (a) => colorTool(String(a.color || ''), a.against) },
  { id: 'epoch', name: 'Epoch / date converter', category: 'time',
    description: 'Unix seconds or millis, or any parseable date, in UTC and Asia/Dhaka.',
    example: { value: 1767225600 },
    run: (a) => epochTool(a.value) },
  { id: 'encode', name: 'Encode', category: 'encoding',
    description: 'Text to base64, hex or URL-encoding.',
    example: { text: 'hello', format: 'base64' },
    run: (a) => encodeTool(String(a.text || ''), a.format || 'base64') },
  { id: 'decode', name: 'Decode', category: 'encoding',
    description: 'Base64, hex or URL-encoding back to text.',
    example: { text: 'aGVsbG8=', format: 'base64' },
    run: (a) => decodeTool(String(a.text || ''), a.format || 'base64') },
  { id: 'sha256', name: 'SHA-256 hash', category: 'security',
    description: 'SHA-256 of any text, computed locally.',
    example: { text: 'abc' },
    run: (a) => ({ sha256: sha256Hex(String(a.text || '')) }) },
  { id: 'jwt', name: 'JWT decoder', category: 'security',
    description: 'Decode header and payload. The signature is not verified.',
    example: { token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSJ9.signature' },
    run: (a) => jwtDecode(String(a.token || '')) },
  { id: 'cron', name: 'Cron explainer', category: 'dev',
    description: 'Explain a 5-field cron expression and list its next runs.',
    example: { expression: '5 9 * * 1-5', count: 5 },
    run: (a) => cronTool(String(a.expression || ''), a.from, a.count) },
  { id: 'regex', name: 'Regex tester', category: 'dev',
    description: 'All matches with index and capture groups (max 200).',
    example: { pattern: '(\\d+)', flags: 'g', text: 'a12 b345' },
    run: (a) => regexTool(String(a.pattern || ''), a.flags, String(a.text || '')) },
  { id: 'loan', name: 'Loan / EMI calculator', category: 'money',
    description: 'Monthly payment, total paid and total interest.',
    example: { principal: 500000, annualRatePercent: 12, months: 36 },
    run: (a) => loanTool(Number(a.principal), Number(a.annualRatePercent), Number(a.months)) },
  { id: 'percent', name: 'Percentage calculator', category: 'money',
    description: 'Modes: of, change, tip, discount.',
    example: { mode: 'discount', a: 1200, b: 25 },
    run: (a) => percentTool(a.mode || 'of', Number(a.a), Number(a.b)) },
  { id: 'uuid', name: 'UUID generator', category: 'dev',
    description: 'Random version-4 UUIDs (up to 100).',
    example: { count: 3 },
    run: (a) => uuidTool(a.count) },
  { id: 'subnet', name: 'IP subnet calculator', category: 'network',
    description: 'Network, broadcast, netmask, host range and private-range check for a CIDR.',
    example: { cidr: '192.168.1.10/24' },
    run: (a) => subnetTool(String(a.cidr || '')) },
  { id: 'aspect', name: 'Aspect ratio', category: 'design',
    description: 'Simplified ratio, megapixels and scaled dimensions.',
    example: { width: 1920, height: 1080, targetWidth: 1280 },
    run: (a) => aspectTool(Number(a.width), Number(a.height), Number(a.targetWidth), Number(a.targetHeight)) },
  { id: 'roman', name: 'Roman numerals', category: 'convert',
    description: 'Number to roman, or roman back to number (1-3999).',
    example: { value: 2026 },
    run: (a) => typeof a.value === 'number' || /^\d+$/.test(String(a.value))
      ? { roman: toRoman(Number(a.value)) } : { number: fromRoman(String(a.value)) } },
  { id: 'number-words', name: 'Number to words', category: 'convert',
    description: 'English words for whole numbers up to 999,999,999.',
    example: { value: 1234567 },
    run: (a) => ({ words: numberWords(Number(a.value)) }) },
];

function listTools() {
  return TOOLS.map(({ id, name, category, description, example }) => ({ id, name, category, description, example }));
}

function runTool(id, args) {
  const tool = TOOLS.find((t) => t.id === id);
  if (!tool) throw new Error('unknown tool: ' + id + ' (try list)');
  return tool.run(args || {});
}

const api = {
  UNITS, convertUnit, generatePassword, passwordStrength, humanDuration,
  jsonTool, jsonPath, parseCsv, csvToJson, jsonToCsv, markdownTable,
  textStats, slugify, caseConvert, diffLines,
  parseColor, colorTool, epochTool, relativeTime,
  encodeTool, decodeTool, sha256Hex, jwtDecode,
  parseCron, cronTool, regexTool, loanTool, percentTool,
  uuidTool, isUuid, subnetTool, aspectTool, toRoman, fromRoman, numberWords,
  TOOLS, listTools, runTool,
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.UT6 = api;
