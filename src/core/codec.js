'use strict';

const { normalizeFormat, getSupportedFormatNames } = require('./formats');
const { repairMojibake } = require('./mojibake');
const { segmentGraphemes, isEmojiGrapheme } = require('./emoji');

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });

function toSurrogateEscapes(codePoint) {
  if (codePoint <= 0xFFFF) {
    return `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
  }

  const adjusted = codePoint - 0x10000;
  const high = 0xD800 + (adjusted >> 10);
  const low = 0xDC00 + (adjusted & 0x3FF);
  return `\\u${high.toString(16).toUpperCase()}\\u${low.toString(16).toUpperCase()}`;
}

function toFixedUnicodeEscape(codePoint) {
  return codePoint <= 0xFFFF ? `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}` : `\\U${codePoint.toString(16).toUpperCase().padStart(8, '0')}`;
}

function toUtf8Bytes(value, prefix = '') {
  return Array.from(Buffer.from(value, 'utf8'), (byte) => (`${prefix}${byte.toString(16).toUpperCase().padStart(2, '0')}`)).join('');
}

function encodeCodePoint(codePoint, format) {
  const character = String.fromCodePoint(codePoint);
  const hex = codePoint.toString(16).toUpperCase();

  switch (format) {
    case 'unicode-braced':
      return `\\u{${hex}}`;
    case 'surrogate':
      return toSurrogateEscapes(codePoint);
    case 'python':
    case 'c-universal':
      return toFixedUnicodeEscape(codePoint);
    case 'hex-braced':
      return `\\x{${hex}}`;
    case 'html':
      return `&#x${hex};`;
    case 'html-decimal':
      return `&#${codePoint};`;
    case 'css':
      return `\\${hex} `;
    case 'codepoint':
      return `U+${hex.padStart(4, '0')}`;
    case 'url':
      return toUtf8Bytes(character, '%');
    case 'utf8-hex':
      return toUtf8Bytes(character, '\\x');
    case 'base64':
      return `~b64{${Buffer.from(character, 'utf8').toString('base64')}}`;
    case 'literal':
      return character;
    default:
      throw new TypeError(`Unsupported normalized format: ${format}`);
  }
}

function encodeEmojiGrapheme(grapheme, format) {
  const normalized = normalizeFormat(format);
  if (normalized === 'url') return toUtf8Bytes(grapheme, '%');
  if (normalized === 'utf8-hex') return toUtf8Bytes(grapheme, '\\x');
  if (normalized === 'base64') {
    return `~b64{${Buffer.from(grapheme, 'utf8').toString('base64')}}`;
  }
  if (normalized === 'octal') {
    return Array.from(Buffer.from(grapheme, 'utf8'), (byte) => `\\${byte.toString(8).padStart(3, '0')}`).join('');
  }
  if (normalized === 'binary') {
    return `~bin{${Array.from(Buffer.from(grapheme, 'utf8'), (byte) => byte.toString(2).padStart(8, '0')).join(' ')}}`;
  }
  if (normalized === 'hex-spaced') {
    return `~hex{${Array.from(Buffer.from(grapheme, 'utf8'), (byte) => byte.toString(16).toUpperCase().padStart(2, '0')).join(' ')}}`;
  }
  if (normalized === 'sql-unicode') {
    const escapes = Array.from(grapheme, (character) => `\\+${character.codePointAt(0).toString(16).toUpperCase().padStart(6, '0')}`).join('');
    return `U&'${escapes}'`;
  }
  if (normalized === 'powershell') {
    return Array.from(grapheme, (character) => `${String.fromCharCode(96)}u{${character.codePointAt(0).toString(16).toUpperCase()}}`).join('');
  }
  if (normalized === 'haskell') {
    return Array.from(grapheme, (character) => `\\x${character.codePointAt(0).toString(16).toUpperCase()}\\&`).join('');
  }
  if (normalized === 'codepoint') {
    return Array.from(grapheme, (character) => (
      encodeCodePoint(character.codePointAt(0), normalized)
    )).join(' ');
  }

  let output = '';
  for (const character of grapheme) {
    output += encodeCodePoint(character.codePointAt(0), normalized);
  }
  return output;
}

function normalizeAllowed(allowed) {
  if (allowed == null || allowed === '*' || (typeof allowed === 'string' && allowed.trim().toLowerCase() === 'all')) return null;
  const values = allowed instanceof Set ? Array.from(allowed) : Array.isArray(allowed) ? allowed : typeof allowed === 'string' ? allowed.split(/[;,\s]+/).map((entry) => entry.trim()).filter(Boolean) : null;
  if (!values || values.length === 0) {
    throw new TypeError('"allowed" must be "all" or contain at least one supported format.');
  }
  const result = new Set();
  for (const entry of values) {
    if (typeof entry !== 'string' || !entry.trim()) {
      throw new TypeError('Every item in "allowed" must be a non-empty format string.');
    }
    const value = entry.trim();
    if (value === '*' || value.toLowerCase() === 'all') return null;
    result.add(normalizeFormat(value));
  }
  return result;
}

function allowedToArray(allowed) {
  return allowed == null ? null : Array.from(allowed);
}

function countPrecedingBackslashes(source, index) {
  let count = 0;
  for (let cursor = index - 1; cursor >= 0 && source[cursor] === '\\'; cursor -= 1) {
    count += 1;
  }
  return count;
}

function renderMappedEntries(entries) {
  const decoded = entries.map((entry) => entry.value).join('');
  let output = '';
  let segmentOffset = 0;
  for (const segment of segmentGraphemes(decoded)) {
    const segmentEnd = segmentOffset + segment.length;
    const overlapping = entries.filter((entry) => (
      entry.start < segmentEnd && entry.end > segmentOffset
    ));
    output += isEmojiGrapheme(segment) ? segment : overlapping.map((entry) => entry.raw).join('');
    segmentOffset = segmentEnd;
  }
  return output;
}

function decodeMappedRun(match, offset, whole, tokenPattern, parseToken) {
  if (countPrecedingBackslashes(whole, offset) > 0) return match;
  const entries = [];
  let cursor = 0;
  tokenPattern.lastIndex = 0;
  let tokenMatch;
  while ((tokenMatch = tokenPattern.exec(match)) !== null) {
    const value = parseToken(tokenMatch);
    if (value == null) return match;
    entries.push({
      raw: tokenMatch[0],
      value,
      start: cursor,
      end: cursor + value.length
    });
    cursor += value.length;
  }
  return entries.length ? renderMappedEntries(entries) : match;
}

function parseScalar(value) {
  if (!Number.isInteger(value) || value < 0 || value > 0x10FFFF) return null;
  if (value >= 0xD800 && value <= 0xDFFF) return null;
  return String.fromCodePoint(value);
}

function decodeUnicodeToken(tokenMatch) {
  const raw = tokenMatch[0];
  const braced = raw.match(/^\\u\{([0-9a-fA-F]{1,6})\}$/);
  const fixed = raw.match(/^\\u([0-9a-fA-F]{4})$/);
  if (!braced && !fixed) return null;
  const value = Number.parseInt((braced || fixed)[1], 16);
  if (!Number.isInteger(value) || value > 0x10FFFF) return null;
  return value <= 0xFFFF ? String.fromCharCode(value) : String.fromCodePoint(value);
}

function decodeUnicodeEscapes(source, mode = 'all') {
  const braced = String.raw`\\u\{[0-9a-fA-F]{1,6}\}`;
  const fixed = String.raw`\\u[0-9a-fA-F]{4}`;
  const pattern = mode === 'braced' ? new RegExp(`(?:${braced})+`, 'g') : mode === 'fixed' ? new RegExp(`(?:${fixed})+`, 'g') : new RegExp(`(?:${braced}|${fixed})+`, 'g');
  const tokenPattern = new RegExp(`${braced}|${fixed}`, 'g');
  return source.replace(pattern, (match, offset, whole) => (
    decodeMappedRun(match, offset, whole, tokenPattern, decodeUnicodeToken)
  ));
}

function decodePythonEscapes(source) {
  const pattern = /(?:\\u[0-9a-fA-F]{4}|\\U[0-9a-fA-F]{8})+/g;
  const tokenPattern = /\\u([0-9a-fA-F]{4})|\\U([0-9a-fA-F]{8})/g;
  return source.replace(pattern, (match, offset, whole) => decodeMappedRun(match, offset, whole, tokenPattern, (tokenMatch) => {
      const value = Number.parseInt(tokenMatch[1] || tokenMatch[2], 16);
      if (!Number.isInteger(value) || value > 0x10FFFF) return null;
      if (value >= 0xD800 && value <= 0xDFFF) return String.fromCharCode(value);
      return String.fromCodePoint(value);
    }
  ));
}

function decodeHexEscapes(source) {
  const pattern = /(?:\\x\{[0-9a-fA-F]{1,6}\})+/g;
  const tokenPattern = /\\x\{([0-9a-fA-F]{1,6})\}/g;
  return source.replace(pattern, (match, offset, whole) => decodeMappedRun(match, offset, whole, tokenPattern, (tokenMatch) => {
      const value = Number.parseInt(tokenMatch[1], 16);
      if (!Number.isInteger(value) || value > 0x10FFFF) return null;
      if (value >= 0xD800 && value <= 0xDFFF) return String.fromCharCode(value);
      return String.fromCodePoint(value);
    }
  ));
}

function decodeHtmlEntities(source, decimalOnly = false) {
  const pattern = decimalOnly ? /(?:&#\d{1,7};?)+/g : /(?:&#(?:x[0-9a-fA-F]{1,6}|\d{1,7});?)+/gi;
  const tokenPattern = decimalOnly ? /&#(\d{1,7});?/g : /&#(?:x([0-9a-fA-F]{1,6})|(\d{1,7}));?/gi;
  return source.replace(pattern, (match, offset, whole) => decodeMappedRun(match, offset, whole, tokenPattern, (tokenMatch) => {
      const isHex = !decimalOnly && tokenMatch[1] != null;
      const value = Number.parseInt(isHex ? tokenMatch[1] : (decimalOnly ? tokenMatch[1] : tokenMatch[2]), isHex ? 16 : 10);
      return parseScalar(value);
    }
  ));
}

function decodeCssEscapes(source) {
  const pattern = /(?:\\[0-9a-fA-F]{1,6}(?:[\t\n\f\r ]?))+/g;
  const tokenPattern = /\\([0-9a-fA-F]{1,6})(?:[\t\n\f\r ]?)/g;
  return source.replace(pattern, (match, offset, whole) => decodeMappedRun(match, offset, whole, tokenPattern, (tokenMatch) => parseScalar(Number.parseInt(tokenMatch[1], 16))
  ));
}

function decodeUtf8TokenRun(match, offset, whole, tokenPattern) {
  if (countPrecedingBackslashes(whole, offset) > 0) return match;
  const tokens = [];
  tokenPattern.lastIndex = 0;
  let tokenMatch;
  while ((tokenMatch = tokenPattern.exec(match)) !== null) {
    tokens.push({ raw: tokenMatch[0], byte: Number.parseInt(tokenMatch[1], 16) });
  }
  if (!tokens.length) return match;
  const entries = [];
  let cursor = 0;
  for (let index = 0; index < tokens.length;) {
    const first = tokens[index].byte;
    const length = first <= 0x7F ? 1 : first >= 0xC2 && first <= 0xDF ? 2 : first >= 0xE0 && first <= 0xEF ? 3 : first >= 0xF0 && first <= 0xF4 ? 4 : 0;
    if (!length || index + length > tokens.length) return match;
    const group = tokens.slice(index, index + length);
    let value;
    try {
      value = UTF8_DECODER.decode(Uint8Array.from(group, (entry) => entry.byte));
    } catch {
      return match;
    }

    entries.push({
      raw: group.map((entry) => entry.raw).join(''),
      value,
      start: cursor,
      end: cursor + value.length
    });
    cursor += value.length;
    index += length;
  }

  return renderMappedEntries(entries);
}

function decodeUrlEscapes(source) {
  const tokenPattern = /%([0-9a-fA-F]{2})/g;
  return source.replace(/(?:%[0-9a-fA-F]{2})+/g, (match, offset, whole) => (
    decodeUtf8TokenRun(match, offset, whole, tokenPattern)
  ));
}

function decodeUtf8HexEscapes(source) {
  const tokenPattern = /\\x([0-9a-fA-F]{2})/g;
  return source.replace(/(?:\\x[0-9a-fA-F]{2})+/g, (match, offset, whole) => (
    decodeUtf8TokenRun(match, offset, whole, tokenPattern)
  ));
}

function decodeCodepointNotation(source) {
  const pattern = /U\+[0-9a-fA-F]{4,6}(?:[ \t]+U\+[0-9a-fA-F]{4,6})*/g;
  const tokenPattern = /U\+([0-9a-fA-F]{4,6})/g;
  return source.replace(pattern, (match, offset, whole) => decodeMappedRun(match, offset, whole, tokenPattern, (tokenMatch) => parseScalar(Number.parseInt(tokenMatch[1], 16))
  ));
}

function decodeBase64(source) {
  return source.replace(/~b64\{([A-Za-z0-9+/]*={0,2})\}/g, (match, payload) => {
    if (!payload || payload.length % 4 !== 0) return match;
    try {
      const bytes = Buffer.from(payload, 'base64');
      if (bytes.toString('base64') !== payload) return match;
      const decoded = UTF8_DECODER.decode(bytes);
      const graphemes = segmentGraphemes(decoded);
      return graphemes.length > 0 && graphemes.every(isEmojiGrapheme) ? decoded : match;
    } catch {
      return match;
    }
  });
}


function decodeByteNotation(match, offset, whole, tokenPattern, parseByte) {
  if (countPrecedingBackslashes(whole, offset) > 0) return match;
  const bytes = [];
  tokenPattern.lastIndex = 0;
  let token;
  while ((token = tokenPattern.exec(match)) !== null) {
    const byte = parseByte(token);
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) return match;
    bytes.push(byte);
  }
  if (bytes.length < 2) return match;
  let decoded;
  try {
    decoded = UTF8_DECODER.decode(Uint8Array.from(bytes));
  } catch {
    return match;
  }
  const graphemes = segmentGraphemes(decoded);
  return graphemes.length > 0 && graphemes.every(isEmojiGrapheme) ? decoded : match;
}

function decodeOctalEscapes(source) {
  const tokenPattern = /\\([0-7]{3})/g;
  return source.replace(/(?:\\[0-7]{3}){2,}/g, (match, offset, whole) => (
    decodeByteNotation(match, offset, whole, tokenPattern, (token) => Number.parseInt(token[1], 8))
  ));
}

function decodeBinaryEscapes(source) {
  const tokenPattern = /([01]{8})/g;
  return source.replace(/~bin\{([01]{8}(?:[ \t]+[01]{8})+)\}/g, (match, payload, offset, whole) => (
    decodeByteNotation(payload, offset, whole, tokenPattern, (token) => Number.parseInt(token[1], 2))
  ));
}

function decodeSpacedHexEscapes(source) {
  const tokenPattern = /([0-9a-fA-F]{2})/g;
  return source.replace(/~hex\{([0-9a-fA-F]{2}(?:[ \t]+[0-9a-fA-F]{2})+)\}/g, (match, payload, offset, whole) => (
    decodeByteNotation(payload, offset, whole, tokenPattern, (token) => Number.parseInt(token[1], 16))
  ));
}

function decodeSqlUnicode(source) {
  return source.replace(/U&'((?:\\\+[0-9a-fA-F]{6})+)'/gi, (match, body) => {
    const tokenPattern = /\\\+([0-9a-fA-F]{6})/g;
    const entries = [];
    let cursor = 0;
    let token;
    while ((token = tokenPattern.exec(body)) !== null) {
      const value = parseScalar(Number.parseInt(token[1], 16));
      if (value == null) return match;
      entries.push({ raw: token[0], value, start: cursor, end: cursor + value.length });
      cursor += value.length;
    }
    return entries.length ? renderMappedEntries(entries) : match;
  });
}

function decodePowerShell(source) {
  const pattern = /(?:`u\{[0-9a-fA-F]{1,6}\})+/g;
  const tokenPattern = /`u\{([0-9a-fA-F]{1,6})\}/g;
  return source.replace(pattern, (match, offset, whole) => decodeMappedRun(match, offset, whole, tokenPattern, (token) => parseScalar(Number.parseInt(token[1], 16))
  ));
}

function decodeHaskell(source) {
  const pattern = /(?:\\x[0-9a-fA-F]{1,6}\\&)+/g;
  const tokenPattern = /\\x([0-9a-fA-F]{1,6})\\&/g;
  return source.replace(pattern, (match, offset, whole) => decodeMappedRun(match, offset, whole, tokenPattern, (token) => parseScalar(Number.parseInt(token[1], 16))
  ));
}

function decodeEscapes(value, options = {}) {
  let output = String(value);
  const requested = options.format == null ? null : normalizeFormat(options.format);
  const allowedFormats = Array.isArray(options.allowedFormats) ? options.allowedFormats.map((format) => normalizeFormat(format)) : null;
  const selected = requested ? [requested] : allowedFormats ? allowedFormats : getSupportedFormatNames();
  for (const format of selected) {
    switch (format) {
      case 'unicode-braced':
        output = decodeUnicodeEscapes(output, 'braced');
        break;
      case 'surrogate':
        output = decodeUnicodeEscapes(output, 'fixed');
        break;
      case 'python':
      case 'c-universal':
        output = decodePythonEscapes(output);
        break;
      case 'hex-braced':
        output = decodeHexEscapes(output);
        break;
      case 'html':
        output = decodeHtmlEntities(output);
        break;
      case 'html-decimal':
        output = decodeHtmlEntities(output, true);
        break;
      case 'css':
        output = decodeCssEscapes(output);
        break;
      case 'url':
        output = decodeUrlEscapes(output);
        break;
      case 'utf8-hex':
        output = decodeUtf8HexEscapes(output);
        break;
      case 'codepoint':
        output = decodeCodepointNotation(output);
        break;
      case 'base64':
        output = decodeBase64(output);
        break;
      case 'octal':
        output = decodeOctalEscapes(output);
        break;
      case 'binary':
        output = decodeBinaryEscapes(output);
        break;
      case 'hex-spaced':
        output = decodeSpacedHexEscapes(output);
        break;
      case 'sql-unicode':
        output = decodeSqlUnicode(output);
        break;
      case 'powershell':
        output = decodePowerShell(output);
        break;
      case 'haskell':
        output = decodeHaskell(output);
        break;
      case 'literal':
        break;
      default:
        break;
    }
  }

  return output;
}

function transformEncodeChunk(source, options) {
  const format = normalizeFormat(options.format);
  const pieces = segmentGraphemes(source);
  let output = '';
  for (const piece of pieces) {
    if (!isEmojiGrapheme(piece)) {
      output += piece;
      continue;
    }
    output += encodeEmojiGrapheme(piece, format);
  }
  return output;
}

function transformText(value, action, options = {}) {
  const source = String(value);
  const ranges = Array.isArray(options.excludedRanges) ? options.excludedRanges : [];
  const chunks = [];
  let cursor = 0;
  for (const range of ranges) {
    if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end)) continue;
    const start = Math.max(cursor, Math.min(source.length, range.start));
    const end = Math.max(start, Math.min(source.length, range.end));
    if (start > cursor) chunks.push({ start: cursor, end: start, excluded: false });
    if (end > start) chunks.push({ start, end, excluded: true });
    cursor = Math.max(cursor, end);
  }

  if (cursor < source.length) chunks.push({ start: cursor, end: source.length, excluded: false });
  if (chunks.length === 0 && source.length > 0) chunks.push({ start: 0, end: source.length, excluded: false });

  let output = '';
  const repairBudget = action === 'repair' ? { value: options.maxRepairAttempts ?? (typeof options.retry === 'object' && options.retry ? options.retry.maxAttempts : undefined) ?? 4096 } : null;
  for (const chunk of chunks) {
    const text = source.slice(chunk.start, chunk.end);
    if (chunk.excluded) {
      output += text;
    } else if (action === 'encode') {
      output += transformEncodeChunk(text, options);
    } else if (action === 'decode') {
      output += decodeEscapes(text, { format: options.decodeFormat, allowedFormats: options.allowedFormats });
    } else if (action === 'repair') {
      const decoded = decodeEscapes(text, { format: options.decodeFormat, allowedFormats: options.allowedFormats });
      const repaired = repairMojibake(decoded, {
        retry: options.retry,
        repairMap: options.repairMap,
        maxAttempts: options.maxRepairAttempts,
        budget: repairBudget
      });
      if (options.repairReport && typeof options.repairReport === 'object') {
        options.repairReport.repaired += repaired.repaired;
        options.repairReport.attempts += repaired.attempts;
        options.repairReport.ambiguous.push(...repaired.ambiguous, ...repaired.unresolved);
      }
      output += transformEncodeChunk(repaired.value, options);
    } else {
      throw new TypeError(`Unknown AES action: ${action}`);
    }
  }

  return output;
}

module.exports = {
  decodeEscapes,
  encodeEmojiGrapheme,
  allowedToArray,
  normalizeAllowed,
  transformText
};
