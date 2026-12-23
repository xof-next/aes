'use strict';

const SCRIPT_EXTENSIONS = new Set([
  '.js', '.cjs', '.mjs', '.jsx', '.ts', '.cts', '.mts', '.tsx', '.vue', '.svelte'
]);

const HTML_EXTENSIONS = new Set(['.html', '.htm', '.xml', '.svg', '.vue', '.svelte']);

function parseArgs(args) {
  const rawTokens = Array.isArray(args) ? args : (args == null ? [] : [args]);
  const tokens = rawTokens.flatMap((token) => (
    typeof token === 'string' ? token.trim().split(/\s+/).filter(Boolean) : []
  ));
  const skipped = new Set();
  let debug = false;
  let retry = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const value = tokens[index].trim();
    if (!value) continue;
    if (value === '--debug' || value === 'debug') {
      debug = true;
      continue;
    }
    if (value.startsWith('--debug=')) {
      debug = !['false', '0', 'off', 'no'].includes(value.slice('--debug='.length).toLowerCase());
      continue;
    }
    if (value === '--no-debug') {
      debug = false;
      continue;
    }
    if (value === '--retry') {
      const next = tokens[index + 1];
      if (next && /^\d+$/.test(next)) {
        retry = Math.max(1, Math.min(Number.parseInt(next, 10), 5));
        index += 1;
      } else {
        retry = 3;
      }
      continue;
    }
    if (value.startsWith('--retry=')) {
      const raw = value.slice('--retry='.length);
      retry = /^\d+$/.test(raw) ? Math.max(0, Math.min(Number.parseInt(raw, 10), 5)) : 3;
      continue;
    }
    if (value === '--no-retry') {
      retry = 0;
      continue;
    }
    if (value === '--skipped') {
      const next = tokens[index + 1];
      if (next && !next.startsWith('--')) {
        next.split(',').forEach((entry) => skipped.add(entry.toLowerCase()));
        index += 1;
      }
      continue;
    }
    if (value.startsWith('--skipped=')) {
      value.slice('--skipped='.length).split(/[;,]+/).forEach((entry) => skipped.add(entry.toLowerCase()));
      continue;
    }
    if (value === '--skip-comment') {
      skipped.add('comment');
      continue;
    }
    if (value === '--skip-array') {
      skipped.add('array');
      continue;
    }
    if (value.startsWith('--')) continue;
    value.split(',').forEach((entry) => skipped.add(entry.toLowerCase()));
  }
  return Object.freeze({
    skipComments: skipped.has('comment') || skipped.has('comments'),
    skipArrays: skipped.has('array') || skipped.has('arrays'),
    debug,
    retry
  });
}

function skipQuoted(source, start, quote) {
  let cursor = start + 1;
  while (cursor < source.length) {
    const character = source[cursor];
    if (character === '\\') {
      cursor += 2;
      continue;
    }
    if (character === quote) return cursor + 1;
    if ((quote === "'" || quote === '"') && (character === '\n' || character === '\r')) {
      return cursor;
    }
    cursor += 1;
  }
  return source.length;
}

function canStartRegex(previousToken) {
  if (!previousToken) return true;
  if (previousToken.type === 'word') {
    return new Set([
      'return', 'throw', 'case', 'delete', 'void', 'typeof', 'instanceof',
      'in', 'of', 'yield', 'await', 'else', 'do'
    ]).has(previousToken.value);
  }
  return new Set([
    '=', '(', '[', '{', ',', ':', ';', '!', '?', '=>', '+', '-', '*',
    '%', '&', '|', '^', '~', '<', '>', '&&', '||', '??', '==', '===',
    '!=', '!==', '+=', '-=', '*=', '/=', 'return'
  ]).has(previousToken.value);
}

function skipRegex(source, start) {
  let cursor = start + 1;
  let inCharacterClass = false;

  while (cursor < source.length) {
    const character = source[cursor];
    if (character === '\\') {
      cursor += 2;
      continue;
    }
    if (character === '[') inCharacterClass = true;
    else if (character === ']') inCharacterClass = false;
    else if (character === '/' && !inCharacterClass) {
      cursor += 1;
      while (/[a-z]/i.test(source[cursor] || '')) cursor += 1;
      return cursor;
    } else if (character === '\n' || character === '\r') {
      return cursor;
    }
    cursor += 1;
  }

  return source.length;
}

function readToken(source, index) {
  const character = source[index];
  if (/[A-Za-z_$]/.test(character)) {
    let end = index + 1;
    while (/[A-Za-z0-9_$]/.test(source[end] || '')) end += 1;
    return { token: { type: 'word', value: source.slice(index, end) }, end };
  }
  if (/[0-9]/.test(character)) {
    let end = index + 1;
    while (/[A-Za-z0-9_.]/.test(source[end] || '')) end += 1;
    return { token: { type: 'number', value: source.slice(index, end) }, end };
  }
  const multi = ['?.', '=>', '&&', '||', '??', '===', '!==', '==', '!=', '+=', '-=', '*=', '/='];
  const match = multi.find((item) => source.startsWith(item, index));
  if (match) return { token: { type: 'punctuation', value: match }, end: index + match.length };
  return { token: { type: 'punctuation', value: character }, end: index + 1 };
}

function isArrayLiteralStart(previousToken) {
  if (!previousToken) return true;
  if (previousToken.type === 'word') {
    return ['return', 'throw', 'yield', 'await', 'case'].includes(previousToken.value);
  }
  return new Set([
    '=', '(', '{', ':', ',', ';', '=>', '?', '||', '&&', '??',
    '!', '~', '+', '-', '*', '%', '&', '|', '^', '<', '>'
  ]).has(previousToken.value);
}

function skipTemplateExpression(source, start) {
  let cursor = start;
  let braceDepth = 0;
  let previousToken = null;
  while (cursor < source.length) {
    const character = source[cursor];
    if (character === "'" || character === '"') {
      cursor = skipQuoted(source, cursor, character);
      previousToken = { type: 'value', value: 'string' };
      continue;
    }
    if (character === '`') {
      cursor = skipTemplateLiteral(source, cursor);
      previousToken = { type: 'value', value: 'template' };
      continue;
    }
    if (character === '/' && source[cursor + 1] === '/') {
      cursor += 2;
      while (cursor < source.length && source[cursor] !== '\n' && source[cursor] !== '\r') cursor += 1;
      continue;
    }
    if (character === '/' && source[cursor + 1] === '*') {
      cursor += 2;
      const end = source.indexOf('*/', cursor);
      cursor = end < 0 ? source.length : end + 2;
      continue;
    }
    if (character === '/' && canStartRegex(previousToken)) {
      cursor = skipRegex(source, cursor);
      previousToken = { type: 'value', value: 'regex' };
      continue;
    }
    if (character === '{') {
      braceDepth += 1;
      previousToken = { type: 'punctuation', value: '{' };
      cursor += 1;
      continue;
    }
    if (character === '}') {
      if (braceDepth === 0) return cursor + 1;
      braceDepth -= 1;
      previousToken = { type: 'punctuation', value: '}' };
      cursor += 1;
      continue;
    }
    if (/\s/.test(character)) {
      cursor += 1;
      continue;
    }
    const parsed = readToken(source, cursor);
    previousToken = parsed.token;
    cursor = parsed.end;
  }
  return source.length;
}

function skipTemplateLiteral(source, start) {
  let cursor = start + 1;
  while (cursor < source.length) {
    if (source[cursor] === '\\') {
      cursor += 2;
      continue;
    }
    if (source[cursor] === '`') return cursor + 1;
    if (source[cursor] === '$' && source[cursor + 1] === '{') {
      cursor = skipTemplateExpression(source, cursor + 2);
      continue;
    }
    cursor += 1;
  }
  return source.length;
}

function findArrayEnd(source, start) {
  let depth = 1;
  let cursor = start + 1;
  let previousToken = null;
  while (cursor < source.length) {
    const character = source[cursor];
    if (character === "'" || character === '"') {
      cursor = skipQuoted(source, cursor, character);
      previousToken = { type: 'value', value: 'string' };
      continue;
    }
    if (character === '`') {
      cursor = skipTemplateLiteral(source, cursor);
      previousToken = { type: 'value', value: 'template' };
      continue;
    }
    if (character === '/' && source[cursor + 1] === '/') {
      cursor += 2;
      while (cursor < source.length && source[cursor] !== '\n' && source[cursor] !== '\r') cursor += 1;
      continue;
    }
    if (character === '/' && source[cursor + 1] === '*') {
      cursor += 2;
      const end = source.indexOf('*/', cursor);
      cursor = end < 0 ? source.length : end + 2;
      continue;
    }
    if (character === '/' && canStartRegex(previousToken)) {
      cursor = skipRegex(source, cursor);
      previousToken = { type: 'value', value: 'regex' };
      continue;
    }
    if (character === '[') {
      depth += 1;
      previousToken = { type: 'punctuation', value: '[' };
      cursor += 1;
      continue;
    }
    if (character === ']') {
      depth -= 1;
      cursor += 1;
      if (depth === 0) return cursor;
      previousToken = { type: 'punctuation', value: ']' };
      continue;
    }
    if (/\s/.test(character)) {
      cursor += 1;
      continue;
    }
    const parsed = readToken(source, cursor);
    previousToken = parsed.token;
    cursor = parsed.end;
  }

  return source.length;
}

function collectExcludedRanges(source, options = {}) {
  const skipComments = Boolean(options.skipComments);
  const skipArrays = Boolean(options.skipArrays);
  if (!skipComments && !skipArrays) return [];
  const ranges = [];
  function scanCode(start, stopAtTemplateBrace = false) {
    let cursor = start;
    let previousToken = null;
    let braceDepth = 0;
    while (cursor < source.length) {
      const character = source[cursor];
      if (character === "'" || character === '"') {
        cursor = skipQuoted(source, cursor, character);
        previousToken = { type: 'value', value: 'string' };
        continue;
      }
      if (character === '`') {
        cursor = scanTemplate(cursor);
        previousToken = { type: 'value', value: 'template' };
        continue;
      }
      if (character === '<' && source.startsWith('<!--', cursor)) {
        const commentStart = cursor;
        const end = source.indexOf('-->', cursor + 4);
        cursor = end < 0 ? source.length : end + 3;
        if (skipComments) ranges.push({ start: commentStart, end: cursor });
        continue;
      }
      if (character === '/' && source[cursor + 1] === '/') {
        const commentStart = cursor;
        cursor += 2;
        while (cursor < source.length && source[cursor] !== '\n' && source[cursor] !== '\r') cursor += 1;
        if (skipComments) ranges.push({ start: commentStart, end: cursor });
        continue;
      }
      if (character === '/' && source[cursor + 1] === '*') {
        const commentStart = cursor;
        cursor += 2;
        const end = source.indexOf('*/', cursor);
        cursor = end < 0 ? source.length : end + 2;
        if (skipComments) ranges.push({ start: commentStart, end: cursor });
        continue;
      }
      if (character === '/' && canStartRegex(previousToken)) {
        cursor = skipRegex(source, cursor);
        previousToken = { type: 'value', value: 'regex' };
        continue;
      }
      if (character === '[' && skipArrays && isArrayLiteralStart(previousToken)) {
        const arrayStart = cursor;
        cursor = findArrayEnd(source, cursor);
        ranges.push({ start: arrayStart, end: cursor });
        previousToken = { type: 'punctuation', value: ']' };
        continue;
      }
      if (stopAtTemplateBrace && character === '{') {
        braceDepth += 1;
        previousToken = { type: 'punctuation', value: '{' };
        cursor += 1;
        continue;
      }
      if (stopAtTemplateBrace && character === '}') {
        if (braceDepth === 0) return cursor + 1;
        braceDepth -= 1;
        previousToken = { type: 'punctuation', value: '}' };
        cursor += 1;
        continue;
      }
      if (/\s/.test(character)) {
        cursor += 1;
        continue;
      }
      const parsed = readToken(source, cursor);
      previousToken = parsed.token;
      cursor = parsed.end;
    }
    return source.length;
  }

  function scanTemplate(start) {
    let cursor = start + 1;
    while (cursor < source.length) {
      if (source[cursor] === '\\') {
        cursor += 2;
        continue;
      }
      if (source[cursor] === '`') return cursor + 1;
      if (source[cursor] === '$' && source[cursor + 1] === '{') {
        cursor = scanCode(cursor + 2, true);
        continue;
      }
      cursor += 1;
    }
    return source.length;
  }

  scanCode(0, false);
  ranges.sort((left, right) => left.start - right.start || left.end - right.end);
  const merged = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && range.start <= previous.end) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

function isScriptExtension(extension) {
  return SCRIPT_EXTENSIONS.has(String(extension).toLowerCase());
}

function isHtmlExtension(extension) {
  return HTML_EXTENSIONS.has(String(extension).toLowerCase());
}

module.exports = {
  collectExcludedRanges,
  isHtmlExtension,
  isScriptExtension,
  parseArgs
};
