'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const create = require('../index');

function temporaryDirectory() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'xof-aes-'));
}

function writeFile(root, name, value) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value, 'utf8');
  return file;
}

test('encodes a supplementary emoji as a Unicode scalar escape', () => {
  const aes = create();
  assert.equal(aes.encodeText('look 🔮'), 'look \\u{1F52E}');
});

test('supports UTF-8, UTF-16 and UTF-32 format aliases', () => {
  assert.equal(create({ allowed: 'UTF-8' }).encodeText('🔮'), '\\xF0\\x9F\\x94\\xAE');
  assert.equal(create({ allowed: 'UTF-16' }).encodeText('🔮'), '\\uD83D\\uDD2E');
  assert.equal(create({ allowed: 'UTF-32' }).encodeText('🔮'), '\\U0001F52E');
  assert.equal(create({ format: 'UTF' }).encodeText('🔮'), '\\xF0\\x9F\\x94\\xAE');
});

test('allowed selects formats, not a list of allowed emoji', () => {
  const aes = create({ allowed: ['UTF-8', 'UTF-16'] });
  assert.equal(aes.encodeText('😀🔥 سلام ภาษาไทย 漢字'), '\\xF0\\x9F\\x98\\x80\\xF0\\x9F\\x94\\xA5 سلام ภาษาไทย 漢字');
  assert.deepEqual(aes.getConfig().allowed, ['utf8-hex', 'surrogate']);
});

test('rejects emoji literals in allowed because allowed contains formats', () => {
  assert.throws(() => create({ allowed: ['🔮'] }), /Unsupported AES format/);
});

test('preserves extended emoji graphemes and encodes all constituent code points', () => {
  const aes = create();
  assert.equal(
    aes.encodeText('👨‍👩‍👧‍👦'),
    '\\u{1F468}\\u{200D}\\u{1F469}\\u{200D}\\u{1F467}\\u{200D}\\u{1F466}'
  );
  assert.equal(aes.encodeText('🇮🇩'), '\\u{1F1EE}\\u{1F1E9}');
  assert.equal(aes.encodeText('1️⃣'), '\\u{31}\\u{FE0F}\\u{20E3}');
  assert.equal(aes.encodeText('👍🏽'), '\\u{1F44D}\\u{1F3FD}');
  assert.equal(aes.encodeText('🏴‍☠️'), '\\u{1F3F4}\\u{200D}\\u{2620}\\u{FE0F}');
  assert.equal(aes.encodeText('🏳️‍🌈'), '\\u{1F3F3}\\u{FE0F}\\u{200D}\\u{1F308}');
});

test('does not rewrite ordinary symbols or non-emoji Unicode presentation', () => {
  const source = '© ™ ® ♥ ☀︎ مرحباً नमस्ते ภาษาไทย 中文 日本語 한글 e\u0301';
  assert.equal(create().encodeText(source), source);
  assert.equal(create().encodeText('©️ ™️ ♥️'), '\\u{A9}\\u{FE0F} \\u{2122}\\u{FE0F} \\u{2665}\\u{FE0F}');
  assert.equal(create().encodeText('©‍©'), '©‍©');
  assert.equal(create().encodeText('©️‍🔥'), '\\u{A9}\\u{FE0F}\\u{200D}\\u{1F525}');
});

test('preserves multilingual text byte-for-byte around emoji', () => {
  const source = 'العَرَبِيَّة 🔮 हिन्दी 👨‍👩‍👧‍👦 ไทย 🇹🇭 中文 🔥 日本語 한국어 👍🏽';
  const encoded = create().encodeText(source);
  const decoded = create().decodeText(encoded);
  assert.equal(decoded, source);
  assert.ok(encoded.includes('العَرَبِيَّة'));
  assert.ok(encoded.includes('हिन्दी'));
  assert.ok(encoded.includes('ไทย'));
  assert.ok(encoded.includes('中文'));
});

test('round-trips all supported escape formats for emoji graphemes', () => {
  const formats = [
    'unicode-braced', 'surrogate', 'python', 'c-universal', 'hex-braced',
    'html', 'html-decimal', 'css', 'url', 'utf8-hex', 'codepoint', 'base64', 'literal'
  ];
  const samples = ['🔮', '👨‍👩‍👧‍👦', '🇮🇩', '1️⃣', '👍🏽', '🏴‍☠️', '©️'];
  for (const format of formats) {
    const aes = create({ format });
    for (const sample of samples) {
      const encoded = aes.encodeText(sample);
      const decoded = aes.decodeText(encoded, { format });
      assert.equal(decoded, sample, `${format} failed round-trip for ${sample}`);
    }
  }
});

test('decodes all known language escape styles without requiring source language', () => {
  const input = [
    '\\u{1F52E}', '\\uD83D\\uDD25', '\\U0001F600', '\\x{1F525}',
    '&#x1F52E;', '&#128302;', '\\1F52E ', '%F0%9F%94%AE',
    '\\xF0\\x9F\\x94\\xAE', 'U+1F52E', '~b64{8J+Urg==}'
  ].join(' | ');
  const expected = ['🔮', '🔥', '😀', '🔥', '🔮', '🔮', '🔮', '🔮', '🔮', '🔮', '🔮'].join(' | ');
  assert.equal(create().decodeText(input), expected);
});

test('allowed restricts decoder formats while multiple formats remain supported', () => {
  const utf8Only = create({ allowed: 'UTF-8' });
  assert.equal(
    utf8Only.decodeText('\\xF0\\x9F\\x94\\xAE | \\u{1F52E}'),
    '🔮 | \\u{1F52E}'
  );
  const twoFormats = create({ allowed: ['UTF-8', 'UTF-16'] });
  assert.equal(twoFormats.decodeText('\\xF0\\x9F\\x94\\xAE | \\uD83D\\uDD2E'), '🔮 | 🔮');
});

test('tagged Base64 decoder leaves mixed ordinary text untouched', () => {
  const mixed = Buffer.from('text 🔮', 'utf8').toString('base64');
  const input = `~b64{${mixed}}`;
  assert.equal(create().decodeText(input), input);
  assert.equal(create().decodeText('~b64{8J+Urg==}'), '🔮');
});

test('decoder leaves non-emoji escapes and invalid Unicode scalars untouched', () => {
  const source = '\\u0041 \\u{0042} %20 &#65; \\u{110000} \\u{D800}';
  assert.equal(create().decodeText(source), source);
});

test('does not decode escape-like text preceded by an escape slash', () => {
  const source = String.raw`\\u{1F52E}`;
  assert.equal(create().decodeText(source), source);
});

test('debug accessors support strings, flat arrays, one-item arrays and nested arrays', () => {
  const aes = create();
  assert.equal(aes['🔮'].encode({ log: false }), '\\u{1F52E}');
  assert.equal(aes['\\u{1F52E}'].decode({ log: false }), '🔮');
  assert.deepEqual(aes[['😀', '🔥']].encode({ log: false }), ['\\u{1F600}', '\\u{1F525}']);
  assert.deepEqual(aes.array(['🔮']).encode({ log: false }), ['\\u{1F52E}']);
  assert.deepEqual(
    aes.debug([['🔮', '🔥'], ['😀']]).encode({ log: false }),
    [['\\u{1F52E}', '\\u{1F525}'], ['\\u{1F600}']]
  );
});

test('args accepts debug and skipped directives as a single string', () => {
  const logs = [];
  const aes = create({ args: '--debug --skipped comment --skipped array', logger: (entry) => logs.push(entry) });
  const output = aes.encodeText('const a = "🔮"; // 🔥\nconst b = ["😀"];');
  assert.ok(output.includes('\\u{1F52E}'));
  assert.ok(output.includes('// 🔥'));
  assert.ok(output.includes('["😀"]'));
  assert.ok(logs.some((entry) => entry.type === '@xof/aes:debug'));
});

test('debug accessor logs structured format and change metadata with --debug', () => {
  const logs = [];
  const aes = create({ allowed: 'UTF-8', args: ['--debug'], logger: (entry) => logs.push(entry) });
  const output = aes['🔮'].encode();
  assert.equal(output, '\\xF0\\x9F\\x94\\xAE');
  const meta = logs.find((entry) => entry && entry.type === '@xof/aes:debug');
  assert.ok(meta);
  assert.equal(meta.action, 'encode');
  assert.equal(meta.format, 'utf8-hex');
  assert.deepEqual(meta.allowed, ['utf8-hex']);
  assert.equal(meta.changes.changed, true);
  assert.equal(meta.input.emojis, 1);
  assert.equal(meta.output.emojis, 0);
});

test('format accessor applies an explicit format to configured files', () => {
  const cwd = temporaryDirectory();
  const file = writeFile(cwd, 'source.js', 'const x = "🔮";\n');
  const aes = create({ cwd, files: ['./source.js'], logger: () => {} });
  const encoded = aes['surrogate'].encode();
  assert.equal(encoded.files[0].format, 'surrogate');
  assert.match(fs.readFileSync(file, 'utf8'), /\\uD83D\\uDD2E/);
  const repaired = aes['unicode-braced'].repair();
  assert.equal(repaired.summary.changed, 1);
  assert.match(fs.readFileSync(file, 'utf8'), /\\u\{1F52E\}/);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('skip comments and arrays are preserved in JavaScript/TypeScript source', () => {
  const source = [
    'const outside = "🔮";',
    '// comment 🔥',
    '/* block 💧 */',
    'const items = ["🔥", ["💧"]];',
    'const after = "😀";'
  ].join('\n');
  const output = create({ args: ['--skipped comment', '--skipped array'] }).encodeText(source);
  assert.ok(output.includes('outside = "\\u{1F52E}"'));
  assert.match(output, /\/\/ comment 🔥/);
  assert.match(output, /\/\* block 💧 \*\//);
  assert.match(output, /items = \["🔥", \["💧"\]\]/);
  assert.ok(output.includes('after = "\\u{1F600}"'));
});

test('skip parser handles arrays and comments inside template interpolations', () => {
  const source = 'const value = `template 😀 ${call(["🔥"]) + /* inner 💧 */ 1}`;';
  const output = create({ args: ['--skipped comment', '--skipped array'] }).encodeText(source);
  assert.ok(output.includes('template \\u{1F600}'));
  assert.ok(output.includes('["🔥"]'));
  assert.ok(output.includes('/* inner 💧 */'));
});

test('file encoding supports dry-run, atomic write, backup and automatic language formats', () => {
  const cwd = temporaryDirectory();
  const cases = [
    ['src/main.js', 'const icon = "🔮";\n', /\\uD83D\\uDD2E/],
    ['src/main.py', 'icon = "🔮"\n', /\\U0001F52E/],
    ['src/main.go', 'var icon = "🔮"\n', /\\U0001F52E/],
    ['src/main.rs', 'let icon = "🔮";\n', /\\u\{1F52E\}/],
    ['src/main.pl', 'my $icon = "🔮";\n', /\\x\{1F52E\}/],
    ['src/readme.md', 'Emoji 🔮\n', /&#x1F52E;/]
  ];
  for (const [name, content] of cases) writeFile(cwd, name, content);
  const aes = create({ cwd, files: ['src'] });
  const preview = aes.encode({ dryRun: true });
  assert.equal(preview.summary.changed, cases.length);
  assert.match(fs.readFileSync(path.join(cwd, 'src/main.js'), 'utf8'), /🔮/);
  const written = aes.encode({ backup: true });
  assert.equal(written.summary.changed, cases.length);
  cases.forEach(([name, , expected]) => assert.match(fs.readFileSync(path.join(cwd, name), 'utf8'), expected));
  assert.equal(fs.existsSync(path.join(cwd, 'src/main.js.bak')), true);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('files dot recursively processes project files and excludes dependency directories', () => {
  const cwd = temporaryDirectory();
  writeFile(cwd, 'src/index.js', 'const x = "🔮";');
  writeFile(cwd, 'docs/readme.md', 'Emoji 🔥');
  writeFile(cwd, 'node_modules/pkg/index.js', 'const dependency = "💧";');
  writeFile(cwd, '.git/config', 'emoji = "😀"');
  fs.mkdirSync(path.join(cwd, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'assets/image.png'), Buffer.from([0x89, 0x50, 0x4E, 0x47]));

  const logs = [];
  const result = create({ cwd, files: ['.'], args: ['--debug'], logger: (entry) => logs.push(entry) }).encode({ dryRun: true });
  assert.equal(result.summary.changed, 2);
  assert.equal(result.files.some((entry) => entry.file.includes('node_modules')), false);
  assert.equal(result.files.some((entry) => entry.file.includes('.git/')), false);
  assert.equal(result.files.some((entry) => entry.reason === 'binary-extension'), true);
  assert.ok(logs.some((entry) => entry.type === '@xof/aes:debug:meta'));
  assert.ok(logs.some((entry) => entry.type === '@xof/aes:debug:file'));
  assert.ok(logs.some((entry) => entry.type === '@xof/aes:debug:summary'));
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('excludeDirs can be overridden per operation', () => {
  const cwd = temporaryDirectory();
  writeFile(cwd, 'skip/a.txt', 'emoji 🔮');
  writeFile(cwd, 'keep/a.txt', 'emoji 🔥');
  const result = create({ cwd, files: ['.'] }).encode({ dryRun: true, excludeDirs: ['skip'] });
  assert.equal(result.summary.changed, 1);
  assert.equal(result.files.some((entry) => entry.file.startsWith('skip/')), false);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('allowed format forces a selected encoding across unknown text extensions', () => {
  const cwd = temporaryDirectory();
  const file = writeFile(cwd, 'source.unknownlang', 'emoji 🔮; text العربية 中文');
  const result = create({ cwd, files: ['.'], allowed: 'UTF-8' }).encode();
  assert.equal(result.summary.changed, 1);
  const content = fs.readFileSync(file, 'utf8');
  assert.match(content, /\\xF0\\x9F\\x94\\xAE/);
  assert.ok(content.includes('العربية 中文'));
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('custom fileFormats adds explicit syntax mappings for any language extension', () => {
  const cwd = temporaryDirectory();
  const file = writeFile(cwd, 'module.custom', 'main = putStrLn "🔮 العربية 中文"');
  const aes = create({
    cwd,
    files: ['.'],
    fileFormats: { custom: 'UTF-16' },
    args: ['--debug']
  });
  const result = aes.encode({ dryRun: true, log: false });
  assert.equal(result.summary.changed, 1);
  assert.equal(result.files[0].format, 'surrogate');
  assert.equal(result.files[0].formatSource, 'config.fileFormats:.custom');
  assert.equal(aes.getConfig().fileFormats['.custom'], 'surrogate');

  const written = aes.encode({ log: false });
  assert.equal(written.summary.changed, 1);
  assert.match(fs.readFileSync(file, 'utf8'), /\\uD83D\\uDD2E/);
  assert.ok(fs.readFileSync(file, 'utf8').includes('العربية 中文'));
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('automatic encoder skips unknown language extensions instead of guessing', () => {
  const cwd = temporaryDirectory();
  writeFile(cwd, 'source.unknownlang', 'emoji 🔮');
  const result = create({ cwd, files: ['.'] }).encode();
  assert.equal(result.summary.skipped, 1);
  assert.equal(result.files[0].reason, 'unsupported-extension:.unknownlang');
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('decoder auto-detects escapes in text files without source-language assumptions', () => {
  const cwd = temporaryDirectory();
  const file = writeFile(cwd, 'plain.unknownlang', 'A \\u{1F52E} B \\U0001F525');
  const result = create({ cwd, files: ['.'] }).decode();
  assert.equal(result.summary.changed, 1);
  assert.equal(fs.readFileSync(file, 'utf8'), 'A 🔮 B 🔥');
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('repair decodes every allowed format then encodes to the selected target format', () => {
  const aes = create({ allowed: ['UTF-8', 'UTF-16'] });
  assert.equal(aes.repairText('\\uD83D\\uDD2E + \\xF0\\x9F\\x94\\xAE'), '\\xF0\\x9F\\x94\\xAE + \\xF0\\x9F\\x94\\xAE');
});

test('rejects invalid arrays and protects prototype-named debug keys', () => {
  const aes = create();
  assert.throws(() => aes.debug(['🔮', { value: '🔥' }]), /nested arrays of strings/);
  assert.throws(() => aes.array('🔮'), /expects an array/);
  assert.equal(aes['constructor'].encode({ log: false }), 'constructor');
  assert.equal(aes['toString'].encode({ log: false }), 'toString');
  assert.equal(aes['__proto__'].encode({ log: false }), '__proto__');
});

test('debug arrays expose immutable snapshots', () => {
  const accessor = create().debug([['🔮']]);
  assert.equal(Object.isFrozen(accessor.value), true);
  assert.equal(Object.isFrozen(accessor.value[0]), true);
  assert.throws(() => accessor.value[0].push('🔥'), TypeError);
});

test('JSON files retain valid syntax after automatic UTF-16 emoji escaping', () => {
  const cwd = temporaryDirectory();
  const file = writeFile(cwd, 'data.json', JSON.stringify({ text: '😀', language: 'العربية 中文' }));
  const result = create({ cwd, files: ['.'] }).encode();
  assert.equal(result.summary.changed, 1);
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(parsed, { text: '😀', language: 'العربية 中文' });
  assert.match(fs.readFileSync(file, 'utf8'), /\\uD83D\\uDE00/);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('binary, invalid UTF-8 and oversized files are never modified', () => {
  const cwd = temporaryDirectory();
  const invalid = path.join(cwd, 'invalid.txt');
  const oversized = path.join(cwd, 'oversized.txt');
  fs.writeFileSync(invalid, Buffer.from([0xFF, 0xFE]));
  fs.writeFileSync(oversized, 'x'.repeat(128));
  const beforeInvalid = fs.readFileSync(invalid);
  const beforeOversized = fs.readFileSync(oversized);
  const result = create({ cwd, files: ['invalid.txt', 'oversized.txt'], maxFileSize: 64 }).encode();
  assert.equal(result.summary.errors, 2);
  assert.deepEqual(fs.readFileSync(invalid), beforeInvalid);
  assert.deepEqual(fs.readFileSync(oversized), beforeOversized);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('strict mode returns the complete result through AggregateError', () => {
  const cwd = temporaryDirectory();
  writeFile(cwd, 'invalid.txt', '\u0000bad');
  assert.throws(
    () => create({ cwd, files: ['invalid.txt'] }).encode({ strict: true }),
    (error) => error instanceof AggregateError && error.result.summary.errors === 1
  );
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('supports all advertised canonical formats with reversible emoji sequences', () => {
  const aes = create({ allowed: 'ALL', logger: () => {} });
  const samples = ['🔮', '👨‍👩‍👧‍👦', '🇮🇩', '1️⃣', '👍🏽', '🏴‍☠️', '©️'];
  const formatNames = Object.keys(aes.formats);
  assert.equal(formatNames.length, 19);

  for (const format of formatNames) {
    const formatter = create({ format, logger: () => {} });
    for (const sample of samples) {
      const encoded = formatter.encodeText(sample);
      const decoded = formatter.decodeText(encoded, { format });
      assert.equal(decoded, sample, `${format} did not round-trip ${sample}`);
    }
  }
});

test('binary and spaced-hex representations preserve spaces between emoji graphemes', () => {
  const source = '🔮 🔥 👍🏽';
  for (const format of ['binary', 'hex-spaced']) {
    const aes = create({ format, logger: () => {} });
    const encoded = aes.encodeText(source);
    assert.equal(aes.decodeText(encoded, { format }), source);
    assert.match(encoded, format === 'binary' ? /~bin\{/ : /~hex\{/);
  }
});

test('allowed all is case-insensitive and enables every canonical decoder', () => {
  const sources = [
    ['utf-8', '\\xF0\\x9F\\x94\\xAE'],
    ['utf-16', '\\uD83D\\uDD2E'],
    ['UTF-32', '\\U0001F52E'],
    ['sql-unicode', "U&'\\+01F52E'"],
    ['powershell', '`u{1F52E}'],
    ['haskell', '\\x1F52E\\&'],
    ['octal', '\\360\\237\\224\\256'],
    ['binary', '~bin{11110000 10011111 10010100 10101110}'],
    ['hex-spaced', '~hex{F0 9F 94 AE}']
  ];
  for (const allowed of ['all', 'ALL', 'aLl', ['ALL'], new Set(['ALL'])]) {
    const aes = create({ allowed, logger: () => {} });
    for (const [, representation] of sources) {
      assert.equal(aes.decodeText(representation), '🔮');
    }
  }
});

test('aes.all lists canonical formats and per-format capabilities', () => {
  const logs = [];
  const aes = create({ logger: (entry) => logs.push(entry) });
  const catalog = aes.all();
  assert.equal(catalog.package, '@xof/aes');
  assert.equal(catalog.formats.length, Object.keys(aes.formats).length);
  assert.deepEqual(Object.keys(catalog.actions), ['encode', 'decode', 'repair', 'array', 'inspect']);
  assert.ok(catalog.formats.every((entry) => entry.capabilities.includes('array')));
  assert.ok(catalog.formats.some((entry) => entry.languages.includes('PowerShell 6+ double-quoted strings')));
  assert.equal(logs[0].type, '@xof/aes:catalog');
  assert.equal(aes.all({ log: false }).formats.length, catalog.formats.length);
});

test('mojibake retry repairs deterministic UTF-8/Windows-1252 damage only', () => {
  const aes = create({ logger: () => {} });
  assert.equal(aes.repairText('ðŸ”®', { retry: true }), '\\u{1F52E}');
  assert.equal(aes.repairText(' ðŸ”® ', { retry: 2 }), ' \\u{1F52E} ');
  assert.equal(aes.repairText('ðŸ”®', { args: ['--retry', '3'] }), '\\u{1F52E}');
});

test('ambiguous mojibake and lost placeholders are never guessed', () => {
  const aes = create({ logger: () => {} });
  assert.equal(aes.repairText('????', { retry: true }), '????');
  assert.equal(aes.repairText('``', { retry: true }), '``');
  assert.equal(aes.repairText('Ã°Å¸â€Â®', { retry: true }), 'Ã°Å¸â€Â®');
  const report = aes.inspect('???? `` Ã°Å¸â€Â®');
  assert.equal(report.mojibake.ambiguous.length, 2);
  assert.equal(report.mojibake.canRetry, true);
  assert.ok(aes.inspect('Ã°Å¸â€Â®').mojibake.candidates.length > 0);
});

test('repairMap only applies exact explicit replacements and validates input', () => {
  const aes = create({ logger: () => {} });
  assert.equal(aes.repairText('????', { repairMap: { '????': '🔮' } }), '\\u{1F52E}');
  assert.equal(aes.repairText('prefix `` suffix', { repairMap: { '``': '🔥' } }), 'prefix \\u{1F525} suffix');
  assert.throws(() => aes.repairText('????', { repairMap: [] }), /plain object/);
  assert.throws(() => aes.repairText('????', { repairMap: { '': 'x' } }), /1-128 characters/);
});

test('retry budget is bounded and retry options accept structured attempts', () => {
  const aes = create({ logger: () => {} });
  assert.equal(aes.repairText('ðŸ”®', { retry: { attempts: 3, maxAttempts: 64 } }), '\\u{1F52E}');
  assert.throws(() => aes.repairText('ðŸ”®', { retry: 'unlimited' }), /retry/);
  assert.throws(() => aes.repairText('ðŸ”®', { retry: true, maxRepairAttempts: 999999 }), /maxAttempts/);
});

test('recursive discovery does not follow project symlinks or escape cwd', () => {
  const cwd = temporaryDirectory();
  const outside = temporaryDirectory();
  writeFile(outside, 'outside.js', 'const hidden = "🔮";');
  fs.symlinkSync(outside, path.join(cwd, 'linked-outside'), 'dir');

  const direct = create({ cwd, files: [path.join(outside, 'outside.js')], logger: () => {} }).encode();
  assert.equal(direct.files[0].status, 'skipped');
  assert.equal(direct.files[0].reason, 'outside-cwd');

  const recursive = create({ cwd, files: ['.'], logger: () => {} }).encode({ dryRun: true });
  assert.equal(recursive.files.some((entry) => entry.file.includes('linked-outside/outside.js')), false);
  assert.equal(fs.readFileSync(path.join(outside, 'outside.js'), 'utf8'), 'const hidden = "🔮";');
  fs.rmSync(cwd, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

test('secure file writes preserve a verified backup and clean temporary files', () => {
  const cwd = temporaryDirectory();
  const file = writeFile(cwd, 'src/index.js', 'const icon = "🔮";');
  const original = fs.readFileSync(file);
  const result = create({ cwd, files: ['src/index.js'], logger: () => {} }).encode({ backup: true });
  assert.equal(result.summary.changed, 1);
  assert.deepEqual(fs.readFileSync(`${file}.bak`), original);
  assert.match(fs.readFileSync(file, 'utf8'), /\\uD83D\\uDD2E/);
  assert.equal(fs.readdirSync(path.dirname(file)).some((name) => name.endsWith('.tmp')), false);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('file repair reports deterministic and unresolved mojibake without guessing', () => {
  const cwd = temporaryDirectory();
  writeFile(cwd, 'repair.txt', 'ðŸ”® ???? `` Ã°Å¸â€Â®');
  const result = create({ cwd, files: ['repair.txt'], args: ['--debug', '--retry', '3'], logger: () => {} }).repair();
  assert.equal(result.summary.mojibakeRepaired, 1);
  assert.ok(result.summary.unresolvedMojibake >= 3);
  const output = fs.readFileSync(path.join(cwd, 'repair.txt'), 'utf8');
  assert.match(output, /\\u\{1F52E\}/);
  assert.match(output, /\?\?\?\?/);
  assert.match(output, /Ã°Å¸â€Â®/);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('debug array repair reports retries and ambiguous tokens without flattening', () => {
  const logs = [];
  const aes = create({
    args: ['--debug', '--retry', '3'],
    logger: (entry) => logs.push(entry)
  });
  const output = aes.array(['ðŸ”®', '????', '``']).repair();
  assert.deepEqual(output, ['\\u{1F52E}', '????', '``']);
  const metadata = logs.find((entry) => entry && entry.type === '@xof/aes:debug');
  assert.ok(metadata);
  assert.equal(metadata.repair.repaired, 1);
  assert.equal(metadata.repair.ambiguous.length, 2);
  assert.equal(metadata.repair.mojibake.length, 3);
});

test('automatic mappings cover additional language and document ecosystems', () => {
  const cwd = temporaryDirectory();
  const cases = [
    ['component.jsx', 'const icon = "🔮";', /\\uD83D\\uDD2E/],
    ['component.tsx', 'const icon = "🔥";', /\\uD83D\\uDD25/],
    ['data.yml', 'icon: "🔮"', /\\U0001F52E/],
    ['infra.tf', 'name = "🔥"', /\\U0001F525/],
    ['module.clj', '(def icon "🔮")', /\\uD83D\\uDD2E/],
    ['script.ps1', '$icon = "🔮"', /`u\{1F52E\}/],
    ['Main.hs', 'icon = "🔮"', /\\x1F52E\\&/],
    ['Main.cr', 'icon = "🔮"', /\\u\{1F52E\}/],
    ['schema.xsd', '<value>🔮</value>', /&#x1F52E;/]
  ];
  for (const [name, content] of cases) writeFile(cwd, name, content);
  const result = create({ cwd, files: ['.'], logger: () => {} }).encode();
  assert.equal(result.summary.changed, cases.length);
  for (const [name, , expected] of cases) {
    assert.match(fs.readFileSync(path.join(cwd, name), 'utf8'), expected, name);
  }
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('file reader rejects content that exceeds the configured cap without writing it', () => {
  const cwd = temporaryDirectory();
  const file = writeFile(cwd, 'growing.txt', '😀'.repeat(100));
  const original = fs.readFileSync(file);
  const result = create({ cwd, files: ['growing.txt'], maxFileSize: 64, logger: () => {} }).encode();
  assert.equal(result.summary.errors, 1);
  assert.deepEqual(fs.readFileSync(file), original);
  fs.rmSync(cwd, { recursive: true, force: true });
});

test('explicit repairMap can recover a user-confirmed ambiguous mojibake sequence', () => {
  const aes = create({ logger: () => {} });
  assert.equal(
    aes.repairText('Ã°Å¸â€Â®', {
      retry: true,
      repairMap: { 'Ã°Å¸â€Â®': '🔮' }
    }),
    '\\u{1F52E}'
  );
});

test('repairMap rejects unpaired UTF-16 surrogates to avoid lossy UTF-8 writes', () => {
  const aes = create({ logger: () => {} });
  assert.throws(
    () => aes.repairText('bad', { repairMap: { bad: String.fromCharCode(0xD800) } }),
    /well-formed Unicode/
  );
});
