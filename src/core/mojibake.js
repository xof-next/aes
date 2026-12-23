'use strict';

const { collectEmoji } = require('./emoji');

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });
const CP1252_EXTRA = new Map([
  [0x20AC, 0x80], [0x201A, 0x82], [0x0192, 0x83], [0x201E, 0x84],
  [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87], [0x02C6, 0x88],
  [0x2030, 0x89], [0x0160, 0x8A], [0x2039, 0x8B], [0x0152, 0x8C],
  [0x017D, 0x8E], [0x2018, 0x91], [0x2019, 0x92], [0x201C, 0x93],
  [0x201D, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02DC, 0x98], [0x2122, 0x99], [0x0161, 0x9A], [0x203A, 0x9B],
  [0x0153, 0x9C], [0x017E, 0x9E], [0x0178, 0x9F]
]);

const CP1252_RUN = /[\u0080-\u00FF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u2013-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]{2,96}/gu;
const SUSPICIOUS_MOJIBAKE = /(?:Ã.|Â.|â€|ðŸ|Ð.|ï¿|Å¸|Ã°)/u;
const AMBIGUOUS_LOSS = /(?:\?{2,}|`{2,}|[\uFFFD\u25A1\u25A0\u25FB-\u25FE]+)/gu;
const DEFAULT_MAX_ATTEMPTS = 4096;
const MAX_ATTEMPTS = 20000;
const MAX_REPAIR_MAP_ENTRIES = 256;

function toWindows1252Bytes(value) {
  const bytes = [];
  for (const character of value) {
    const point = character.codePointAt(0);
    if (point <= 0xFF) bytes.push(point);
    else if (CP1252_EXTRA.has(point)) bytes.push(CP1252_EXTRA.get(point));
    else return null;
  }
  return Uint8Array.from(bytes);
}

function decodeUtf8(bytes) {
  try {
    return UTF8_DECODER.decode(bytes);
  } catch {
    return null;
  }
}

function getInvalidContinuationPosition(bytes) {
  for (let index = 0; index < bytes.length;) {
    const first = bytes[index];
    if (first <= 0x7F) {
      index += 1;
      continue;
    }
    const length = first >= 0xC2 && first <= 0xDF ? 2 : first >= 0xE0 && first <= 0xEF ? 3 : first >= 0xF0 && first <= 0xF4 ? 4 : 0;
    if (!length) return index;
    for (let offset = 1; offset < length; offset += 1) {
      const position = index + offset;
      if (position >= bytes.length) return position;
      const current = bytes[position];
      if (current < 0x80 || current > 0xBF) return position;
      if (offset === 1) {
        if (first === 0xE0 && current < 0xA0) return position;
        if (first === 0xED && current > 0x9F) return position;
        if (first === 0xF0 && current < 0x90) return position;
        if (first === 0xF4 && current > 0x8F) return position;
      }
    }
    index += length;
  }
  return -1;
}

function normalizeRetry(retry) {
  if (retry === true) return 3;
  if (retry === false || retry == null || retry === 0) return 0;
  if (Number.isInteger(retry) && retry > 0) return Math.min(retry, 5);
  if (typeof retry === 'object' && retry && Number.isInteger(retry.attempts)) {
    return Math.max(0, Math.min(retry.attempts, 5));
  }
  throw new TypeError('"retry" must be a boolean, integer from 1 to 5, or { attempts }.');
}

function normalizeMaxAttempts(value) {
  if (value == null) return DEFAULT_MAX_ATTEMPTS;
  if (!Number.isInteger(value) || value < 64 || value > MAX_ATTEMPTS) {
    throw new TypeError(`"maxAttempts" must be an integer between 64 and ${MAX_ATTEMPTS}.`);
  }
  return value;
}

function collectRepairCandidates(candidate, depth, maxDepth, budget, visited, candidates) {
  if (budget.value <= 0 || depth > maxDepth || candidates.size > 1 || visited.has(candidate)) return;
  visited.add(candidate);
  budget.value -= 1;
  const bytes = toWindows1252Bytes(candidate);
  if (!bytes || bytes.length === 0 || bytes.length > 128) return;
  const direct = decodeUtf8(bytes);
  if (direct != null && direct !== candidate) {
    const directEmojis = collectEmoji(direct);
    if (directEmojis.length > 0 && direct === directEmojis.join('')) {
      candidates.add(direct);
      if (candidates.size > 1) return;
    } else if (depth < maxDepth) {
      collectRepairCandidates(direct, depth + 1, maxDepth, budget, visited, candidates);
    }
  }

  if (depth >= maxDepth || budget.value <= 0 || candidates.size > 1) return;
  const insertAt = getInvalidContinuationPosition(bytes);
  if (insertAt < 0 || insertAt > bytes.length) return;

  for (let byte = 0x80; byte <= 0xBF && budget.value > 0 && candidates.size <= 1; byte += 1) {
    const repairedBytes = new Uint8Array(bytes.length + 1);
    repairedBytes.set(bytes.subarray(0, insertAt), 0);
    repairedBytes[insertAt] = byte;
    repairedBytes.set(bytes.subarray(insertAt), insertAt + 1);
    const decoded = decodeUtf8(repairedBytes);
    if (decoded == null || decoded === candidate) continue;
    const emojis = collectEmoji(decoded);
    if (emojis.length > 0 && decoded === emojis.join('')) {
      candidates.add(decoded);
      continue;
    }
    collectRepairCandidates(decoded, depth + 1, maxDepth, budget, visited, candidates);
  }
}

function collectAmbiguousLoss(value) {
  const matches = String(value).match(AMBIGUOUS_LOSS) || [];
  return matches.map((token) => ({
    token,
    recoverable: false,
    reason: token.includes('?') ? 'question-marks-do-not-contain-original-codepoints' : token.includes('`') ? 'backticks-are-valid-text-and-do-not-identify-an-original-emoji' : 'replacement-or-square-glyph-does-not-contain-original-codepoints'
  }));
}

function isWellFormedUnicode(value) {
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index);
    if (unit >= 0xD800 && unit <= 0xDBFF) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xDC00 && next <= 0xDFFF)) return false;
      index += 1;
    } else if (unit >= 0xDC00 && unit <= 0xDFFF) {
      return false;
    }
  }
  return true;
}

function normalizeRepairMap(value) {
  if (value == null) return [];
  if (typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new TypeError('"repairMap" must be a plain object of exact source-to-target replacements.');
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_REPAIR_MAP_ENTRIES) {
    throw new RangeError(`"repairMap" supports at most ${MAX_REPAIR_MAP_ENTRIES} entries.`);
  }
  return entries.map(([source, target]) => {
    if (!source || source.length > 128 || typeof target !== 'string' || target.length > 256) {
      throw new TypeError('Each repairMap key must contain 1-128 characters and each value must be a string of at most 256 characters.');
    }
    if (!isWellFormedUnicode(source) || !isWellFormedUnicode(target)) {
      throw new TypeError('repairMap keys and values must contain well-formed Unicode (no unpaired UTF-16 surrogates).');
    }
    return [source, target];
  }).sort((left, right) => right[0].length - left[0].length);
}

function applyRepairMap(source, entries) {
  let output = source;
  let repaired = 0;
  for (const [from, to] of entries) {
    if (!output.includes(from)) continue;
    const pieces = output.split(from);
    repaired += pieces.length - 1;
    output = pieces.join(to);
  }
  return { value: output, repaired };
}

function repairMojibake(value, options = {}) {
  const source = String(value);
  const maxDepth = normalizeRetry(options.retry);
  const repairMap = normalizeRepairMap(options.repairMap);
  const mapped = applyRepairMap(source, repairMap);
  const maxAttempts = normalizeMaxAttempts(options.maxAttempts ?? (typeof options.retry === 'object' && options.retry ? options.retry.maxAttempts : undefined));
  const budget = options.budget && typeof options.budget === 'object' ? options.budget : { value: maxAttempts };
  if (!Number.isInteger(budget.value) || budget.value < 0 || budget.value > MAX_ATTEMPTS) {
    throw new TypeError('Internal retry budget is invalid.');
  }
  const initialBudget = budget.value;
  let repaired = mapped.repaired;
  let attempts = 0;
  const unresolved = [];
  let output = mapped.value;
  if (maxDepth > 0 && SUSPICIOUS_MOJIBAKE.test(output)) {
    output = output.replace(CP1252_RUN, (run, offset) => {
      if (!SUSPICIOUS_MOJIBAKE.test(run) || budget.value <= 0) return run;
      const candidates = new Set();
      collectRepairCandidates(run, 0, maxDepth, budget, new Set(), candidates);
      if (candidates.size === 1 && budget.value > 0) {
        repaired += 1;
        return candidates.values().next().value;
      }
      if (candidates.size > 1) {
        unresolved.push({
          text: run,
          recoverable: false,
          reason: 'multiple-valid-emoji-candidates; refusing-to-guess',
          candidates: [...candidates].slice(0, 12),
          start: offset
        });
      } else {
        unresolved.push({
          text: run,
          recoverable: false,
          reason: budget.value <= 0 ? 'retry-budget-exhausted' : 'no-valid-emoji-reconstruction',
          candidates: [],
          start: offset
        });
      }
      return run;
    });
  }

  attempts = initialBudget - budget.value;
  return {
    value: output,
    repaired,
    attempts,
    ambiguous: collectAmbiguousLoss(output),
    unresolved
  };
}

function inspectMojibake(value) {
  const source = String(value);
  const candidates = [];
  for (const match of source.matchAll(CP1252_RUN)) {
    if (SUSPICIOUS_MOJIBAKE.test(match[0])) {
      candidates.push({ start: match.index, end: match.index + match[0].length, text: match[0] });
    }
  }
  return {
    candidates,
    ambiguous: collectAmbiguousLoss(source),
    canRetry: candidates.length > 0
  };
}

module.exports = {
  collectAmbiguousLoss,
  inspectMojibake,
  normalizeRetry,
  repairMojibake
};
