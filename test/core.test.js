'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core');

test('units: length, mass, data and temperature', () => {
  assert.ok(Math.abs(core.convertUnit(100, 'km', 'mi').result - 62.1371) < 0.001);
  assert.equal(core.convertUnit(1, 'kg', 'g').result, 1000);
  assert.equal(core.convertUnit(1, 'gib', 'mib').result, 1024);
  assert.equal(core.convertUnit(100, 'c', 'f').result, 212);
  assert.equal(core.convertUnit(32, 'f', 'c').result, 0);
  assert.throws(() => core.convertUnit(1, 'kg', 'km'), /cannot convert/);
  assert.throws(() => core.convertUnit(1, 'furlong', 'm'), /unknown unit/);
});

test('password generator honours length and sets', () => {
  const p = core.generatePassword({ length: 24 });
  assert.equal(p.password.length, 24);
  assert.ok(p.entropyBits > 100);
  const digits = core.generatePassword({ length: 12, lower: false, upper: false, symbols: false });
  assert.match(digits.password, /^[23456789]{12}$/);
  assert.throws(() => core.generatePassword({ lower: false, upper: false, digits: false, symbols: false }));
});

test('password strength flags weak passwords', () => {
  const weak = core.passwordStrength('password123');
  assert.equal(weak.label, 'weak');
  assert.ok(weak.warnings.length >= 1);
  const strong = core.passwordStrength('correct horse battery staple 42!');
  assert.ok(['strong', 'excellent'].includes(strong.label));
});

test('json format, minify, validate and path', () => {
  assert.equal(core.jsonTool('{"a":1}', 'minify').output, '{"a":1}');
  assert.match(core.jsonTool('{"a":1}', 'format').output, /\n/);
  assert.equal(core.jsonTool('[1,2]', 'validate').type, 'array');
  assert.throws(() => core.jsonTool('{nope', 'format'), /invalid JSON/);
  assert.equal(core.jsonPath('{"users":[{"name":"Ada"}]}', 'users[0].name').value, 'Ada');
  assert.throws(() => core.jsonPath('{"a":1}', 'b.c'), /path not found/);
});

test('csv round trip with quoted fields', () => {
  const parsed = core.csvToJson('name,note\nAda,"hi, there"\nBo,"say ""yo"""');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.records[0].note, 'hi, there');
  assert.equal(parsed.records[1].note, 'say "yo"');
  const back = core.jsonToCsv(JSON.stringify(parsed.records));
  assert.match(back.csv, /"hi, there"/);
  assert.equal(core.markdownTable('a,b\n1,2').markdown.split('\n').length, 3);
});

test('text stats, case and slug', () => {
  const stats = core.textStats('One two three. Four five!');
  assert.equal(stats.words, 5);
  assert.equal(stats.sentences, 2);
  assert.equal(core.caseConvert('hello world example', 'camel'), 'helloWorldExample');
  assert.equal(core.caseConvert('helloWorld', 'snake'), 'hello_world');
  assert.equal(core.caseConvert('Hello World!', 'constant'), 'HELLO_WORLD');
  assert.equal(core.slugify('Café Über Cool!'), 'cafe-uber-cool');
});

test('line diff counts added and removed', () => {
  const d = core.diffLines('one\ntwo\nthree', 'one\n2\nthree\nfour');
  assert.equal(d.added, 2);
  assert.equal(d.removed, 1);
  assert.equal(d.unchanged, 2);
  assert.match(d.diff, /\+ four/);
});

test('colour conversion and WCAG contrast', () => {
  const c = core.colorTool('#2563eb', '#ffffff');
  assert.equal(c.rgb, 'rgb(37, 99, 235)');
  assert.ok(c.contrastRatio > 4.5);
  assert.equal(c.wcagAA, true);
  assert.equal(core.colorTool('rgb(255, 0, 0)').hex, '#ff0000');
  assert.equal(core.colorTool('hsl(120, 100%, 50%)').hex, '#00ff00');
  assert.equal(core.colorTool('#000', '#fff').contrastRatio, 21);
  assert.throws(() => core.colorTool('banana'), /unrecognised/);
});

test('epoch conversion both ways', () => {
  const e = core.epochTool(1767225600);
  assert.equal(e.iso, '2026-01-01T00:00:00.000Z');
  assert.match(e.dhaka, /Asia\/Dhaka/);
  assert.equal(core.epochTool('2026-01-01T00:00:00Z').epochSeconds, 1767225600);
  assert.equal(core.epochTool(1767225600000).epochSeconds, 1767225600);
});

test('encode/decode round trips', () => {
  for (const format of ['base64', 'hex', 'url']) {
    const encoded = core.encodeTool('héllo world?', format).output;
    assert.equal(core.decodeTool(encoded, format).output, 'héllo world?');
  }
  assert.equal(core.encodeTool('hello', 'base64').output, 'aGVsbG8=');
  assert.throws(() => core.decodeTool('zz', 'hex'), /not valid hex/);
});

test('sha256 matches known vectors', () => {
  assert.equal(core.sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(core.sha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  const crypto = require('node:crypto');
  for (const sample of ['The quick brown fox jumps over the lazy dog', 'héllo', 'x'.repeat(5000)]) {
    assert.equal(core.sha256Hex(sample),
      crypto.createHash('sha256').update(sample, 'utf8').digest('hex'));
  }
});

test('jwt decode reads header and payload, states no verification', () => {
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
    'eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSIsImV4cCI6MTg5MzQ1NjAwMH0.signature';
  const out = core.jwtDecode(token);
  assert.equal(out.header.alg, 'HS256');
  assert.equal(out.payload.name, 'Ada');
  assert.equal(out.expired, false);
  assert.match(out.note, /NOT verified/);
  assert.throws(() => core.jwtDecode('only.two'), /three/);
});

test('cron explains and finds next runs', () => {
  const out = core.cronTool('5 9 * * 1-5', '2026-12-28T00:00:00', 3); // a Monday
  assert.equal(out.nextRunsUtc.length, 3);
  assert.match(out.meaning, /minute 5/);
  const every = core.cronTool('*/15 * * * *', '2026-12-28T10:07:00', 2);
  assert.equal(new Date(every.nextRunsUtc[0]).getMinutes() % 15, 0);
  assert.throws(() => core.cronTool('99 * * * *'), /out of range/);
  assert.throws(() => core.cronTool('* * * *'), /5 fields/);
});

test('regex tester returns matches and groups', () => {
  const out = core.regexTool('(\\d+)', 'g', 'a12 b345');
  assert.equal(out.count, 2);
  assert.equal(out.matches[1].match, '345');
  assert.equal(out.matches[0].groups[0], '12');
  assert.throws(() => core.regexTool('(', 'g', 'x'), /invalid regex/);
});

test('loan and percent maths', () => {
  const loan = core.loanTool(500000, 12, 36);
  assert.ok(Math.abs(loan.monthlyPayment - 16607.15) < 1);
  assert.ok(loan.totalInterest > 90000);
  assert.equal(core.loanTool(1200, 0, 12).monthlyPayment, 100);
  assert.equal(core.percentTool('discount', 1200, 25).finalPrice, 900);
  assert.equal(core.percentTool('change', 80, 100).result, 25);
  assert.equal(core.percentTool('of', 15, 200).result, 30);
});

test('uuid, subnet, aspect, roman, words', () => {
  const { uuids } = core.uuidTool(5);
  assert.equal(uuids.length, 5);
  assert.ok(uuids.every((u) => core.isUuid(u)));
  assert.equal(new Set(uuids).size, 5);
  const net = core.subnetTool('192.168.1.10/24');
  assert.equal(net.network, '192.168.1.0');
  assert.equal(net.broadcast, '192.168.1.255');
  assert.equal(net.usableHosts, 254);
  assert.equal(net.isPrivate, true);
  assert.equal(core.subnetTool('8.8.8.8/32').totalAddresses, 1);
  const aspect = core.aspectTool(1920, 1080, 1280);
  assert.equal(aspect.ratio, '16:9');
  assert.equal(aspect.scaledHeight, 720);
  assert.equal(core.toRoman(2026), 'MMXXVI');
  assert.equal(core.fromRoman('MMXXVI'), 2026);
  assert.throws(() => core.fromRoman('IIII'), /not a valid/);
  assert.equal(core.numberWords(1234567), 'one million two hundred thirty-four thousand five hundred sixty-seven');
  assert.equal(core.numberWords(0), 'zero');
});

test('registry: every tool runs with its own example', () => {
  const tools = core.listTools();
  assert.equal(tools.length, 26);
  for (const t of tools) {
    const result = core.runTool(t.id, JSON.parse(JSON.stringify(t.example)));
    assert.ok(result && typeof result === 'object', t.id + ' returned an object');
  }
  assert.throws(() => core.runTool('nope', {}), /unknown tool/);
});
