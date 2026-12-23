'use strict';

function unicodeProperty(expression) {
  try {
    return new RegExp(expression, 'u');
  } catch {
    return null;
  }
}

const EXTENDED_PICTOGRAPHIC = unicodeProperty('\\p{Extended_Pictographic}');
const EMOJI_PRESENTATION = unicodeProperty('\\p{Emoji_Presentation}');
const EMOJI_MODIFIER_BASE = unicodeProperty('\\p{Emoji_Modifier_Base}');
const REGIONAL_INDICATOR = unicodeProperty('\\p{Regional_Indicator}');
const REGIONAL_INDICATOR_START = 0x1F1E6;
const REGIONAL_INDICATOR_END = 0x1F1FF;
const VS15 = '\uFE0E';
const VS16 = '\uFE0F';
const ZWJ = '\u200D';
const KEYCAP = '\u20E3';
const TAG_START = 0xE0020;
const TAG_END = 0xE007F;
const KEYCAP_PATTERN = /^[0-9#*]\uFE0F?\u20E3$/u;

let segmenter;
try {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' });
  }
} catch {
  segmenter = null;
}

function testProperty(pattern, value) {
  return Boolean(pattern && pattern.test(value));
}

function hasExtendedPictographic(value) {
  return testProperty(EXTENDED_PICTOGRAPHIC, value);
}

function isRegionalIndicatorPair(value) {
  const codePoints = Array.from(value, (character) => character.codePointAt(0));
  return codePoints.length === 2 && codePoints.every((codePoint) => (
    codePoint >= REGIONAL_INDICATOR_START && codePoint <= REGIONAL_INDICATOR_END
  ));
}

function isTagEmoji(value) {
  const points = Array.from(value, (character) => character.codePointAt(0));
  if (points.length < 3 || points[points.length - 1] !== TAG_END) return false;
  if (!points.slice(1, -1).every((point) => point >= TAG_START && point < TAG_END)) return false;
  return hasExtendedPictographic(String.fromCodePoint(points[0]));
}

function isEmojiComponent(value) {
  if (!value || value.includes(VS15)) return false;
  if (value.includes(VS16) && hasExtendedPictographic(value)) return true;

  for (const character of value) {
    if (testProperty(EMOJI_PRESENTATION, character)) return true;
    if (testProperty(EMOJI_MODIFIER_BASE, character) && /[\u{1F3FB}-\u{1F3FF}]/u.test(value)) return true;
  }
  return false;
}

function isEmojiGrapheme(value) {
  if (typeof value !== 'string' || value.length === 0 || value.includes(VS15)) return false;

  if (KEYCAP_PATTERN.test(value)) return true;
  if (isRegionalIndicatorPair(value)) return true;
  if (isTagEmoji(value)) return true;
  if (value.includes(ZWJ)) {
    const components = value.split(ZWJ);
    return components.length > 1 && components.every(isEmojiComponent);
  }
  if (value.includes(VS16) && hasExtendedPictographic(value)) return true;

  return isEmojiComponent(value);
}

function fallbackSegments(value) {
  const codePoints = Array.from(value);
  const output = [];
  let current = '';
  let regionalCount = 0;

  for (const character of codePoints) {
    const point = character.codePointAt(0);
    const previous = current ? Array.from(current).at(-1) : '';
    const previousPoint = previous ? previous.codePointAt(0) : -1;
    const isRegional = point >= REGIONAL_INDICATOR_START && point <= REGIONAL_INDICATOR_END;
    const previousRegional = previousPoint >= REGIONAL_INDICATOR_START && previousPoint <= REGIONAL_INDICATOR_END;
    const joinsPrevious = Boolean(current) && (point === 0x200D || previousPoint === 0x200D || point === 0xFE0E || point === 0xFE0F || (point >= 0x1F3FB && point <= 0x1F3FF) || (point >= TAG_START && point <= TAG_END) || (previousPoint >= TAG_START && previousPoint <= TAG_END) || (isRegional && previousRegional && regionalCount % 2 === 1));
    if (!current || joinsPrevious) {
      current += character;
    } else {
      output.push(current);
      current = character;
      regionalCount = 0;
    }
    if (isRegional) regionalCount += 1;
    else if (point !== 0xFE0F && point !== 0xFE0E) regionalCount = 0;
  }
  if (current) output.push(current);
  return output;
}

function segmentGraphemes(value) {
  const source = String(value);
  if (!source) return [];
  if (!segmenter) return fallbackSegments(source);
  return Array.from(segmenter.segment(source), (entry) => entry.segment);
}

function collectEmoji(value) {
  return segmentGraphemes(value).filter(isEmojiGrapheme);
}

module.exports = {
  collectEmoji,
  isEmojiGrapheme,
  segmentGraphemes
};
