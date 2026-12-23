'use strict';

const DEFINITIONS = Object.freeze({
  'unicode-braced': Object.freeze({
    name: 'unicode-braced',
    aliases: [
      'unicode-braced', 'unicode-brace', 'unicode-escape', 'unicode-scalar',
      'braced', 'u-brace', 'ascii', 'escape', 'unicode-scalar-escape',
      'javascript-codepoint', 'javascript-unicode', 'rust', 'swift', 'ruby',
      'dart', 'lua', 'php', 'elixir', 'crystal', 'cr', 'kotlin-codepoint',
      'deno', 'zig'
    ],
    description: 'Unicode scalar escape: \\u{1F52E}',
    example: '\\u{1F52E}',
    languages: ['JavaScript/ECMAScript (ES2015+)', 'Rust', 'Swift', 'Ruby', 'Dart', 'Lua 5.3+', 'PHP 7+ (double-quoted strings)', 'Elixir', 'Crystal', 'Zig (version/context dependent)']
  }),
  surrogate: Object.freeze({
    name: 'surrogate',
    aliases: [
      'surrogate', 'surrogate-pair', 'unicode', 'json', 'json-string',
      'javascript', 'js', 'java', 'kotlin', 'scala', 'groovy', 'utf16',
      'utf-16', 'utf-16-escape', 'utf16-escape', 'utf16-code-units', 'csharp-unicode',
      'typescript', 'java-properties', 'json-utf16', 'clojure', 'clj', 'cljs', 'cljc', 'edn', 'json-lines'
    ],
    description: 'UTF-16 code-unit escapes: \\uD83D\\uDD2E',
    example: '\\uD83D\\uDD2E',
    languages: ['JSON/JSON5/JSONL', 'JavaScript', 'TypeScript', 'Java', 'Kotlin', 'Scala', 'Groovy', 'C# (UTF-16 code-unit form)', 'Java properties', 'Clojure', 'ClojureScript', 'EDN']
  }),
  python: Object.freeze({
    name: 'python',
    aliases: [
      'python', 'python-unicode', 'python-escape', 'py', 'utf32', 'utf-32',
      'unicode-32', 'python3', 'julia', 'r', 'yaml', 'yml', 'yaml-double-quoted',
      'toml', 'protobuf', 'proto', 'terraform', 'hcl'
    ],
    description: 'Eight-digit Unicode scalar escape: \\U0001F52E',
    example: '\\U0001F52E',
    languages: ['Python', 'Julia', 'R', 'TOML basic strings', 'Protocol Buffers', 'YAML double-quoted scalars', 'Terraform/HCL string contexts']
  }),
  'c-universal': Object.freeze({
    name: 'c-universal',
    aliases: [
      'c-universal', 'c', 'c89', 'c99', 'c11', 'c17', 'c23', 'cpp', 'c++',
      'go', 'golang', 'csharp', 'c#', 'c-sharp', 'ucn', 'universal-character-name',
      'objective-c', 'objectivec', 'objc', 'dlang', 'd', 'fsharp', 'f#'
    ],
    description: 'C-family universal character name: \\U0001F52E',
    example: '\\U0001F52E',
    languages: ['C (C99+ universal names)', 'C++', 'Go', 'C#', 'Objective-C', 'D', 'F# (context-dependent)']
  }),
  'hex-braced': Object.freeze({
    name: 'hex-braced',
    aliases: [
      'hex-braced', 'x-braced', 'perl', 'hex-escape', 'erlang', 'erl',
      'elixir-hex', 'ruby-hex', 'beam'
    ],
    description: 'Braced hexadecimal escape: \\x{1F52E}',
    example: '\\x{1F52E}',
    languages: ['Perl', 'Erlang/OTP', 'BEAM-family string contexts']
  }),
  html: Object.freeze({
    name: 'html',
    aliases: ['html', 'html-entity', 'entity', 'html-hex', 'xml', 'xhtml', 'svg-entity', 'html5'],
    description: 'HTML/XML hexadecimal numeric character reference: &#x1F52E;',
    example: '&#x1F52E;',
    languages: ['HTML5', 'XML 1.0', 'XHTML', 'SVG', 'XSLT', 'WSDL', 'RESX', 'plist XML', 'Markdown/MDX HTML text']
  }),
  'html-decimal': Object.freeze({
    name: 'html-decimal',
    aliases: ['html-decimal', 'decimal-entity', 'html-dec', 'xml-decimal'],
    description: 'HTML decimal numeric character reference: &#128302;',
    example: '&#128302;',
    languages: ['HTML', 'XML']
  }),
  css: Object.freeze({
    name: 'css',
    aliases: ['css', 'css-escape', 'css-hex', 'scss', 'less-css', 'sass-css'],
    description: 'CSS hexadecimal escape: \\1F52E ',
    example: '\\1F52E ',
    languages: ['CSS', 'SCSS', 'Sass', 'Less', 'CSS-in-HTML contexts']
  }),
  url: Object.freeze({
    name: 'url',
    aliases: ['url', 'percent', 'percent-encoding', 'uri', 'url-encode', 'utf8-percent', 'url-percent', 'rfc3986'],
    description: 'UTF-8 percent-encoded bytes: %F0%9F%94%AE',
    example: '%F0%9F%94%AE',
    languages: ['URI/URL components', 'RFC 3986 percent-encoding', 'form-independent percent-encoding']
  }),
  'utf8-hex': Object.freeze({
    name: 'utf8-hex',
    aliases: [
      'utf8-hex', 'utf-8-hex', 'utf8', 'utf-8', 'utf', 'byte-escape',
      'hex-bytes', 'hex-byte', 'byte-hex', 'utf8-byte', 'utf-8-byte'
    ],
    description: 'UTF-8 byte escapes: \\xF0\\x9F\\x94\\xAE',
    example: '\\xF0\\x9F\\x94\\xAE',
    languages: ['C-like byte escapes', 'Python bytes literals (context-dependent)', 'generic escaped byte streams', 'diagnostic byte notation']
  }),
  codepoint: Object.freeze({
    name: 'codepoint',
    aliases: ['codepoint', 'code-points', 'u-plus', 'unicode-point', 'unicode-codepoint', 'unicode-notation'],
    description: 'Unicode code point notation: U+1F52E',
    example: 'U+1F52E',
    languages: ['Unicode diagnostics', 'documentation', 'debug output', 'source-code comments']
  }),
  base64: Object.freeze({
    name: 'base64',
    aliases: ['base64', 'b64', 'base-64', 'tagged-base64'],
    description: 'Tagged UTF-8 Base64: ~b64{8J+Urg==}',
    example: '~b64{8J+Urg==}',
    languages: ['Language-neutral tagged payloads', 'debug/storage formats', 'transport payloads']
  }),
  literal: Object.freeze({
    name: 'literal',
    aliases: ['literal', 'raw', 'none', 'emoji-literal'],
    description: 'Keep the original emoji unchanged.',
    example: '🔮',
    languages: ['Any UTF-8 text context that accepts literal emoji']
  }),
  octal: Object.freeze({
    name: 'octal',
    aliases: ['octal', 'utf8-octal', 'byte-octal', 'c-octal', 'shell-octal', 'octal-bytes'],
    description: 'UTF-8 bytes as three-digit octal escapes: \\360\\237\\224\\256',
    example: '\\360\\237\\224\\256',
    languages: ['C byte escapes', 'POSIX shell printf byte sequences (context-dependent)', 'diagnostic byte notation']
  }),
  binary: Object.freeze({
    name: 'binary',
    aliases: ['binary', 'utf8-binary', 'byte-binary', 'bin', 'binary-bytes'],
    description: 'Tagged UTF-8 bytes in binary: ~bin{11110000 10011111 ...}',
    example: '~bin{11110000 10011111 10010100 10101110}',
    languages: ['Diagnostics', 'binary dumps', 'language-neutral notation']
  }),
  'hex-spaced': Object.freeze({
    name: 'hex-spaced',
    aliases: ['hex-spaced', 'spaced-hex', 'utf8-hex-spaced', 'hex-bytes-spaced'],
    description: 'Tagged UTF-8 bytes as space-separated hexadecimal: ~hex{F0 9F 94 AE}',
    example: '~hex{F0 9F 94 AE}',
    languages: ['Hex dumps', 'diagnostics', 'language-neutral notation']
  }),
  'sql-unicode': Object.freeze({
    name: 'sql-unicode',
    aliases: ['sql-unicode', 'sql', 'postgres-unicode', 'postgresql-unicode'],
    description: "SQL Unicode string literal: U&'\\+01F52E'",
    example: "U&'\\+01F52E'",
    languages: ['PostgreSQL Unicode escape string syntax', 'SQL-standard Unicode escape string syntax']
  }),
  powershell: Object.freeze({
    name: 'powershell',
    aliases: ['powershell', 'pwsh', 'ps', 'ps-escape', 'powershell-unicode'],
    description: 'PowerShell Unicode escape: `u{1F52E}',
    example: '`u{1F52E}',
    languages: ['PowerShell 6+ double-quoted strings', 'PowerShell modules and data files (string context only)']
  }),
  haskell: Object.freeze({
    name: 'haskell',
    aliases: ['haskell', 'hs', 'haskell-escape'],
    description: 'Haskell hexadecimal escape with terminator: \\x1F52E\\&',
    example: '\\x1F52E\\&',
    languages: ['Haskell string literals', 'Literate Haskell code blocks']
  })
});

const ALIASES = new Map();
for (const definition of Object.values(DEFINITIONS)) {
  for (const alias of definition.aliases) {
    const key = alias.trim().toLowerCase();
    const existing = ALIASES.get(key);
    if (existing && existing !== definition.name) {
      throw new Error(`Duplicate AES format alias "${alias}" for ${existing} and ${definition.name}.`);
    }
    ALIASES.set(key, definition.name);
  }
}

function normalizeFormat(format, fallback = 'unicode-braced') {
  if (format == null || format === '') return fallback;
  if (typeof format !== 'string') {
    throw new TypeError('AES format must be a string.');
  }
  const key = format.trim().toLowerCase();
  const normalized = ALIASES.get(key);
  if (!normalized) {
    const supported = Object.keys(DEFINITIONS).join(', ');
    throw new TypeError(`Unsupported AES format "${format}". Supported formats: ${supported}.`);
  }
  return normalized;
}

const FORMATS = Object.freeze(Object.fromEntries(
  Object.entries(DEFINITIONS).map(([name, definition]) => [name, definition.description])
));

function getFormatCatalog() {
  return Object.freeze(Object.values(DEFINITIONS).map((definition) => Object.freeze({
    name: definition.name,
    aliases: Object.freeze([...definition.aliases]),
    description: definition.description,
    example: definition.example,
    languages: Object.freeze([...definition.languages]),
    capabilities: Object.freeze(['encode', 'decode', 'repair', 'array'])
  })));
}

function getSupportedFormatNames() {
  return Object.freeze(Object.keys(DEFINITIONS));
}

module.exports = {
  DEFINITIONS,
  FORMATS,
  getFormatCatalog,
  getSupportedFormatNames,
  normalizeFormat
};
