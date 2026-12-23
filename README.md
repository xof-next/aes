# `@xof/aes`

**A multilingual Unicode emoji encoder, escape-format decoder, and conservative text-repair toolkit for Node.js.**

`@xof/aes` transforms recognized emoji grapheme clusters into language-oriented Unicode escapes or byte representations. It can decode supported representations, inspect suspicious text, repair certain recoverable UTF-8/Windows-1252 mojibake, and recursively process UTF-8 text files with bounded file handling and optional backups.

> **Important:** Despite the package name, this project does **not** implement the Advanced Encryption Standard (AES), cryptographic encryption, hashing for data protection, or secret-key management. Its output is text encoding/escaping, not encryption. Do not use it to protect passwords, tokens, private messages, or other sensitive data.

---

## Table of Contents

- [Overview](#overview)
- [What It Does and Does Not Do](#what-it-does-and-does-not-do)
- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Package Exports](#package-exports)
- [API Reference](#api-reference)
  - [`create(config)`](#createconfig)
  - [`encodeText(value, options)`](#encodetextvalue-options)
  - [`decodeText(value, options)`](#decodetextvalue-options)
  - [`repairText(value, options)`](#repairtextvalue-options)
  - [`encode(options)`, `decode(options)`, and `repair(options)`](#file-operations)
  - [`debug(value)` and `array(values)`](#debugvalue-and-arrayvalues)
  - [`inspect(value)`](#inspectvalue)
  - [`all(options)`](#alloptions)
  - [`getConfig()`, `formats`, and `version`](#getconfig-formats-and-version)
  - [Format accessors](#format-accessors)
- [Supported Formats](#supported-formats)
- [Format Selection and Decoding](#format-selection-and-decoding)
- [Automatic File Format Detection](#automatic-file-format-detection)
- [File Processing](#file-processing)
- [Mojibake Repair](#mojibake-repair)
- [Configuration Reference](#configuration-reference)
- [Argument Directives](#argument-directives)
- [Result Structure](#result-structure)
- [Logging and Diagnostics](#logging-and-diagnostics)
- [TypeScript](#typescript)
- [Testing](#testing)
- [Limitations and Best Practices](#limitations-and-best-practices)
- [License](#license)

---

## Overview

Emoji are not always represented by a single Unicode code point. A displayed emoji may be a grapheme cluster containing multiple code points, such as:

- A flag made from two regional-indicator code points.
- A skin-tone-modified emoji.
- A keycap sequence.
- A family or profession sequence joined with Zero Width Joiner (ZWJ).
- An emoji using a variation selector or tag sequence.

`@xof/aes` segments text into grapheme clusters, identifies clusters that meet its emoji-recognition rules, and transforms those clusters while leaving surrounding text unchanged.

For example:

```js
const create = require('@xof/aes');

const aes = create();
const source = 'Hello ðŸ”® from Indonesia ðŸ‡®ðŸ‡©';

const encoded = aes.encodeText(source);
const decoded = aes.decodeText(encoded);

console.log(encoded);
// Hello \u{1F52E} from Indonesia \u{1F1EE}\u{1F1E9}

console.log(decoded);
// Hello ðŸ”® from Indonesia ðŸ‡®ðŸ‡©
```

The default text encoding is `unicode-braced`. File operations can select a format automatically from the file extension.

## What It Does and Does Not Do

| Capability | Description |
| --- | --- |
| Emoji encoding | Converts recognized emoji graphemes into one of the supported escape or byte representations. |
| Escape decoding | Recognizes supported representations and restores valid emoji graphemes. |
| Mojibake repair | Attempts bounded, conservative repair of certain recoverable UTF-8/Windows-1252 corruption patterns. |
| Text inspection | Reports detected emoji, placeholder characters, decoded content, and suspicious mojibake candidates. |
| File processing | Recursively processes eligible UTF-8 text files, with dry-run, backup, and bounded-write behavior. |
| Cryptographic encryption | **Not supported.** The package does not encrypt data or provide confidentiality. |

## Features

- **19 canonical formats** covering Unicode escapes, UTF-8 byte escapes, HTML entities, CSS escapes, URL percent encoding, Base64, octal, binary, SQL Unicode strings, PowerShell, Haskell, and diagnostic notation.
- **Format aliases**, including `UTF-8`, `UTF-16`, and `UTF-32`.
- **Emoji grapheme awareness** for flags, skin-tone modifiers, keycaps, tag sequences, and common ZWJ sequences.
- **Multilingual text preservation**: ordinary letters, punctuation, symbols, and non-emoji Unicode text are kept unchanged by the encoder.
- **Automatic file-format mapping** for common programming-language, configuration, markup, and documentation extensions.
- **Decoder auto-detection** across all supported formats by default, or a restricted set when configured.
- **Conservative repair** that refuses to guess when multiple possible emoji reconstructions exist or when the original code points have been lost.
- **Explicit repair mappings** for user-confirmed replacements.
- **Nested-array debugging** without flattening the original array structure.
- **File safety controls** including file-size and file-count limits, ignored directories, symbolic-link handling, path-boundary checks, change verification, atomic replacement, and optional backups.
- **Structured diagnostics** through a configurable logger.
- **TypeScript declarations** for the primary package API.
- **No third-party runtime dependencies** in the package manifest.

## Requirements

- Node.js **18 or later**.
- CommonJS-compatible Node.js runtime.
- UTF-8 text input for file operations.

The package uses Node.js built-ins and runtime Unicode facilities. Emoji classification can therefore depend on the Unicode data available in the installed Node.js runtime.

## Installation

```bash
npm install @xof/aes
```

Other package managers can be used as usual:

```bash
pnpm add @xof/aes
```

```bash
yarn add @xof/aes
```

## Quick Start

### Create an instance

```js
const create = require('@xof/aes');

const aes = create();
```

### Encode text

```js
const output = aes.encodeText('Status: online ðŸ”®');

console.log(output);
// Status: online \u{1F52E}
```

### Decode text

```js
const input = String.raw`Status: online \u{1F52E}`;
const output = aes.decodeText(input);

console.log(output);
// Status: online ðŸ”®
```

Without a decoder restriction, `decodeText()` checks all supported canonical formats.

### Select a format

```js
const utf8 = create({ format: 'UTF-8' });
const utf16 = create({ format: 'UTF-16' });
const utf32 = create({ format: 'UTF-32' });

console.log(utf8.encodeText('ðŸ”®'));
// \xF0\x9F\x94\xAE

console.log(utf16.encodeText('ðŸ”®'));
// \uD83D\uDD2E

console.log(utf32.encodeText('ðŸ”®'));
// \U0001F52E
```

### Process a file or directory

```js
const create = require('@xof/aes');

const aes = create({
  cwd: process.cwd(),
  files: ['src', 'README.md']
});

const preview = aes.encode({ dryRun: true, log: false });
console.log(preview.summary);

const result = aes.encode({ backup: true, log: false });
console.log(result.summary);
```

The first operation previews changes without writing. The second writes transformed content and creates backups for changed files.

---

## Package Exports

The package root exports the `create` function and attaches the following properties:

```js
const create = require('@xof/aes');

console.log(typeof create);       // 'function'
console.log(typeof create.create); // 'function'
console.log(create.version);      // '1.0.0' for this package release
console.log(create.formats);      // Canonical format descriptions
```

The following CommonJS destructuring form is also supported:

```js
const { create, formats, version } = require('@xof/aes');
```

The package also defines the `@xof/aes/formats` subpath for direct access to the format registry:

```js
const {
  FORMATS,
  getFormatCatalog,
  getSupportedFormatNames,
  normalizeFormat
} = require('@xof/aes/formats');
```

The primary package entry point is the recommended interface for normal use.

---

## API Reference

Create an instance once and reuse it for multiple operations. Instance configuration provides defaults; operation-level options can override supported settings for an individual call.

### `create(config)`

Creates an AES package instance.

```js
const aes = create({
  format: 'unicode-braced',
  files: ['src'],
  cwd: process.cwd(),
  maxFileSize: 20 * 1024 * 1024,
  maxFiles: 20000
});
```

The complete configuration options are documented in [Configuration Reference](#configuration-reference).

### `encodeText(value, options)`

Encodes recognized emoji graphemes in a string. Non-emoji content is preserved.

```js
const aes = create({ format: 'surrogate' });

const encoded = aes.encodeText('Hello ðŸ‘¨â€ðŸ‘©â€ðŸ‘§â€ðŸ‘¦');
console.log(encoded);
// Hello \uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67\u200D\uD83D\uDC66
```

Signature:

```ts
encodeText(value: string, options?: AESOptions): string
```

Useful options:

- `format`: format to use for this operation.
- `allowed`: restricts the available format set; the first configured format is used for encoding when no explicit format is selected.
- `extension`: provides a source extension for parser-related options such as comment and array skipping.
- `args`: applies supported argument directives, including debug and skip directives.
- `excludedRanges`: provides explicit `{ start, end }` ranges that must not be transformed.
- `logger` and `log`: control logging behavior.

### `decodeText(value, options)`

Decodes recognized emoji representations. By default, the decoder checks every supported format.

```js
const aes = create();

const decoded = aes.decodeText(String.raw`\u{1F52E} + \xF0\x9F\x94\xAE`);
console.log(decoded);
// ðŸ”® + ðŸ”®
```

To restrict decoding to a particular format, provide `format` or `decodeFormat`:

```js
const decoded = aes.decodeText(String.raw`\uD83D\uDD2E`, {
  format: 'surrogate'
});
```

To enable several decoder formats:

```js
const aes = create({ allowed: ['UTF-8', 'UTF-16'] });

const decoded = aes.decodeText(
  String.raw`\xF0\x9F\x94\xAE | \uD83D\uDD2E`
);
```

Signature:

```ts
decodeText(value: string, options?: AESOptions): string
```

The decoder is intentionally conservative. Invalid Unicode scalars, ordinary non-emoji escapes, and escape-like text that is already escaped are left unchanged.

### `repairText(value, options)`

Runs the text-repair pipeline:

1. Decode recognized supported escape representations.
2. Apply any exact replacements supplied through `repairMap`.
3. Optionally retry certain suspicious UTF-8/Windows-1252 mojibake patterns.
4. Encode the recovered emoji using the selected output format.

```js
const aes = create();

const repaired = aes.repairText('Ã°Å¸â€Â®', {
  retry: true
});

console.log(repaired);
// \u{1F52E}
```

Signature:

```ts
repairText(value: string, options?: AESOptions): string
```

`repairText()` does not guarantee recovery. See [Mojibake Repair](#mojibake-repair) for the limits and retry controls.

### File Operations

The instance exposes three file operations:

```js
const result = aes.encode(options);
const result = aes.decode(options);
const result = aes.repair(options);
```

Each operation uses the configured `files` unless `options.files` overrides them.

```js
const aes = create({
  cwd: process.cwd(),
  files: ['src', 'config']
});

const result = aes.encode({
  dryRun: true,
  log: false
});

console.log(result.summary);
```

- `encode()` transforms recognized emoji to the selected output format.
- `decode()` detects and restores supported escape representations.
- `repair()` decodes, attempts configured repair, and re-encodes recovered emoji.

All three return an `AESResult` object. See [Result Structure](#result-structure).

### `debug(value)` and `array(values)`

These methods create a debug accessor for transforming strings or nested arrays of strings without flattening the array structure.

```js
const aes = create();

const single = aes.debug('Status ðŸ”®');
const encoded = single.encode({ format: 'surrogate', log: false });

const grouped = aes.array([
  ['ðŸ”®', 'ðŸ”¥'],
  ['ðŸ˜€']
]);

const output = grouped.encode({ log: false });

console.log(output);
// [ [ '\\u{1F52E}', '\\u{1F525}' ], [ '\\u{1F600}' ] ]
```

`array(values)` requires an array. Both accessors expose a read-only `value` snapshot. The original nested structure is retained.

Available operations on the accessor:

```js
accessor.encode(options);
accessor.decode(options);
accessor.repair(options);
accessor.value;
```

The accessor logs its output by default. Pass `{ log: false }` to suppress that output.

### `inspect(value)`

Inspects a string without modifying it.

```js
const report = aes.inspect('Ã°Å¸â€Â® ????');

console.log(report.emojis);
console.log(report.placeholders);
console.log(report.decoded);
console.log(report.mojibake);
```

The returned object contains:

| Property | Meaning |
| --- | --- |
| `value` | Original input converted to a string. |
| `emojis` | Emoji grapheme clusters detected in the original input. |
| `placeholders` | Count of recognized replacement or square placeholder characters. |
| `decoded` | Input after decoding supported escape formats permitted by the instance configuration. |
| `mojibake.candidates` | Suspicious text ranges that may be eligible for retry repair. |
| `mojibake.ambiguous` | Placeholder-like sequences whose original code points cannot be inferred safely. |
| `mojibake.canRetry` | Indicates whether suspicious mojibake candidates were found; it does not guarantee successful repair. |

### `all(options)`

Returns the package catalog, including the canonical formats, aliases, examples, language-context descriptions, and advertised capabilities.

```js
const catalog = aes.all({ log: false });

console.log(catalog.package);
console.log(catalog.version);
console.table(catalog.formats);
```

The method logs the catalog through the configured logger by default. Use `{ log: false }` to return it without logging.

### `getConfig()`, `formats`, and `version`

```js
const config = aes.getConfig();
const formats = aes.formats;
const version = aes.version;
```

- `getConfig()` returns a frozen snapshot of the instance's effective base configuration.
- `formats` returns the canonical format-name-to-description registry.
- `version` returns the installed package version.

These properties are useful for diagnostics and runtime introspection.

### Format Accessors

An instance also exposes a format accessor for canonical format names and recognized aliases. The accessor provides file-level `encode`, `decode`, and `repair` operations with that format explicitly selected.

```js
const aes = create({
  cwd: process.cwd(),
  files: ['src']
});

const result = aes['surrogate'].encode({
  dryRun: true,
  log: false
});
```

The equivalent explicit option is:

```js
const result = aes.encode({
  format: 'surrogate',
  dryRun: true,
  log: false
});
```

Use bracket notation for aliases or names that are not valid JavaScript identifiers.

---

## Supported Formats

The package currently exposes **19 canonical formats**. Examples below show the representation of the crystal-ball emoji (`ðŸ”®`, U+1F52E).

| Canonical format | Example | Typical context |
| --- | --- | --- |
| `unicode-braced` | `\u{1F52E}` | JavaScript/ECMAScript, Rust, Swift, Ruby, Dart, Lua 5.3+, PHP double-quoted strings, Elixir, Crystal |
| `surrogate` | `\uD83D\uDD2E` | JSON, JavaScript, TypeScript, Java, Kotlin, Scala, Groovy, C#, Java properties, Clojure/EDN |
| `python` | `\U0001F52E` | Python, Julia, R, TOML basic strings, Protocol Buffers, YAML double-quoted scalars, Terraform/HCL string contexts |
| `c-universal` | `\U0001F52E` | C, C++, Go, C#, Objective-C, D, F# in applicable contexts |
| `hex-braced` | `\x{1F52E}` | Perl, Erlang/OTP, selected BEAM-family string contexts |
| `html` | `&#x1F52E;` | HTML5, XML, XHTML, SVG, XSLT, WSDL, RESX, plist XML, Markdown/MDX HTML text |
| `html-decimal` | `&#128302;` | HTML and XML decimal numeric character references |
| `css` | `\1F52E ` | CSS, SCSS, Sass, Less |
| `url` | `%F0%9F%94%AE` | URI/URL percent-encoded UTF-8 bytes |
| `utf8-hex` | `\xF0\x9F\x94\xAE` | Escaped UTF-8 byte sequences and diagnostics |
| `codepoint` | `U+1F52E` | Unicode diagnostics, documentation, and debug output |
| `base64` | `~b64{8J+Urg==}` | Tagged Base64 text payloads |
| `literal` | `ðŸ”®` | Retain the original emoji without escaping |
| `octal` | `\360\237\224\256` | UTF-8 byte escapes and POSIX shell `printf`-style contexts |
| `binary` | `~bin{11110000 10011111 10010100 10101110}` | Tagged binary-byte diagnostics |
| `hex-spaced` | `~hex{F0 9F 94 AE}` | Tagged, space-separated hexadecimal byte diagnostics |
| `sql-unicode` | `U&'\+01F52E'` | PostgreSQL and SQL-standard Unicode escape string syntax |
| `powershell` | `` `u{1F52E} `` | PowerShell 6+ double-quoted string contexts |
| `haskell` | `\x1F52E\&` | Haskell string literals and literate Haskell code |

### Format Aliases

Aliases are case-insensitive. They normalize to one canonical format.

| Canonical format | Supported aliases |
| --- | --- |
| `unicode-braced` | `unicode-braced`, `unicode-brace`, `unicode-escape`, `unicode-scalar`, `braced`, `u-brace`, `ascii`, `escape`, `unicode-scalar-escape`, `javascript-codepoint`, `javascript-unicode`, `rust`, `swift`, `ruby`, `dart`, `lua`, `php`, `elixir`, `crystal`, `cr`, `kotlin-codepoint`, `deno`, `zig` |
| `surrogate` | `surrogate`, `surrogate-pair`, `unicode`, `json`, `json-string`, `javascript`, `js`, `java`, `kotlin`, `scala`, `groovy`, `utf16`, `utf-16`, `utf-16-escape`, `utf16-escape`, `utf16-code-units`, `csharp-unicode`, `typescript`, `java-properties`, `json-utf16`, `clojure`, `clj`, `cljs`, `cljc`, `edn`, `json-lines` |
| `python` | `python`, `python-unicode`, `python-escape`, `py`, `utf32`, `utf-32`, `unicode-32`, `python3`, `julia`, `r`, `yaml`, `yml`, `yaml-double-quoted`, `toml`, `protobuf`, `proto`, `terraform`, `hcl` |
| `c-universal` | `c-universal`, `c`, `c89`, `c99`, `c11`, `c17`, `c23`, `cpp`, `c++`, `go`, `golang`, `csharp`, `c#`, `c-sharp`, `ucn`, `universal-character-name`, `objective-c`, `objectivec`, `objc`, `dlang`, `d`, `fsharp`, `f#` |
| `hex-braced` | `hex-braced`, `x-braced`, `perl`, `hex-escape`, `erlang`, `erl`, `elixir-hex`, `ruby-hex`, `beam` |
| `html` | `html`, `html-entity`, `entity`, `html-hex`, `xml`, `xhtml`, `svg-entity`, `html5` |
| `html-decimal` | `html-decimal`, `decimal-entity`, `html-dec`, `xml-decimal` |
| `css` | `css`, `css-escape`, `css-hex`, `scss`, `less-css`, `sass-css` |
| `url` | `url`, `percent`, `percent-encoding`, `uri`, `url-encode`, `utf8-percent`, `url-percent`, `rfc3986` |
| `utf8-hex` | `utf8-hex`, `utf-8-hex`, `utf8`, `utf-8`, `utf`, `byte-escape`, `hex-bytes`, `hex-byte`, `byte-hex`, `utf8-byte`, `utf-8-byte` |
| `codepoint` | `codepoint`, `code-points`, `u-plus`, `unicode-point`, `unicode-codepoint`, `unicode-notation` |
| `base64` | `base64`, `b64`, `base-64`, `tagged-base64` |
| `literal` | `literal`, `raw`, `none`, `emoji-literal` |
| `octal` | `octal`, `utf8-octal`, `byte-octal`, `c-octal`, `shell-octal`, `octal-bytes` |
| `binary` | `binary`, `utf8-binary`, `byte-binary`, `bin`, `binary-bytes` |
| `hex-spaced` | `hex-spaced`, `spaced-hex`, `utf8-hex-spaced`, `hex-bytes-spaced` |
| `sql-unicode` | `sql-unicode`, `sql`, `postgres-unicode`, `postgresql-unicode` |
| `powershell` | `powershell`, `pwsh`, `ps`, `ps-escape`, `powershell-unicode` |
| `haskell` | `haskell`, `hs`, `haskell-escape` |

### UTF Alias Shortcuts

The following aliases select byte or code-unit-oriented formats:

| Alias | Canonical format | Representation |
| --- | --- | --- |
| `UTF`, `UTF-8`, `UTF8` | `utf8-hex` | UTF-8 bytes such as `\xF0\x9F\x94\xAE` |
| `UTF-16`, `UTF16` | `surrogate` | UTF-16 code units such as `\uD83D\uDD2E` |
| `UTF-32`, `UTF32` | `python` | Eight-digit scalar escape such as `\U0001F52E` |

### Notes on Format Compatibility

The format names describe the representation syntax; they do not guarantee that every output is valid in every location within a language or file. Escape rules are context-sensitive.

- `css` includes a trailing space to terminate the hexadecimal escape when needed. Preserve that delimiter.
- `powershell` is intended for supported PowerShell string contexts; the advertised language context is PowerShell 6+ double-quoted strings.
- `sql-unicode` produces a Unicode escape string literal, not a complete SQL statement.
- `url` percent-encodes UTF-8 bytes. It does not decide whether the result belongs in a URL path, query, or form body.
- `base64`, `binary`, and `hex-spaced` use package-specific tags so the decoder can distinguish these representations from unrelated text.
- `literal` intentionally leaves emoji unchanged; it is not an escaping format.

---

## Format Selection and Decoding

### Choosing an encoding format

A format can be supplied in the instance configuration or an operation's `format` option.

```js
const aes = create({ format: 'python' });
console.log(aes.encodeText('ðŸ”®'));
// \U0001F52E
```

The instance configuration also accepts `encoding` as an alias for `format`:

```js
const aes = create({ encoding: 'UTF-16' });
```

For text operations, the default encoding is `unicode-braced`.

### Restricting supported formats with `allowed`

`allowed` controls the formats that may be selected by the instance. It is **not** an allow-list of emoji characters.

Accepted forms:

```js
create({ allowed: 'UTF-8' });
create({ allowed: ['UTF-8', 'UTF-16'] });
create({ allowed: new Set(['python', 'html']) });
create({ allowed: 'all' });
create({ allowed: '*' });
```

A string can contain comma-, semicolon-, or whitespace-separated formats. Names are case-insensitive.

When a finite list is provided and no explicit `format` is selected, the first normalized entry becomes the encoder's selected format. When decoding, the configured formats define which decoders are checked.

`'all'` and `'*'` mean no format restriction. They do not mean â€œencode the same emoji into all formats at once.â€ Encoding still uses the selected format or the normal default/file mapping.

### Decoder behavior

- With no `format`, `decodeFormat`, or finite `allowed` list, the text decoder tries all canonical formats.
- `format` or `decodeFormat` can force a specific decoder for an operation.
- `allowed` can restrict decoding to one or more formats.
- The decoder preserves malformed escape sequences, invalid Unicode scalars, and decoded ordinary text that does not form recognized emoji graphemes.
- Escape-like text preceded by an escape backslash is not decoded as though it were an active escape.

For `repair()`, `format` selects the output representation. Use `decodeFormat` when the source representation should be constrained to a particular input format.

---

## Automatic File Format Detection

When file encoding or repair runs without an explicit `format` and without a finite `allowed` list, the package selects a default output format from the file extension.

The following mappings are defined in the current source:

| Selected format | Extensions |
| --- | --- |
| `surrogate` | `.js`, `.cjs`, `.mjs`, `.ts`, `.cts`, `.mts`, `.jsx`, `.tsx`, `.json`, `.jsonc`, `.json5`, `.jsonl`, `.ndjson`, `.ipynb`, `.jsonld`, `.geojson`, `.clj`, `.cljs`, `.cljc`, `.edn`, `.java`, `.kt`, `.kts`, `.cs`, `.fs`, `.fsx`, `.scala`, `.sc`, `.groovy`, `.gradle`, `.properties` |
| `python` | `.py`, `.pyw`, `.pyi`, `.pyx`, `.r`, `.jl`, `.toml`, `.proto`, `.yaml`, `.yml`, `.tf`, `.hcl` |
| `c-universal` | `.go`, `.c`, `.h`, `.cc`, `.cpp`, `.cxx`, `.hpp`, `.hxx`, `.mm` |
| `unicode-braced` | `.rs`, `.rb`, `.rake`, `.gemspec`, `.php`, `.phtml`, `.swift`, `.dart`, `.lua`, `.ex`, `.exs`, `.cr`, `.txt`, `.text`, `.log`, `.rst`, `.csv`, `.tsv`, `.adoc` |
| `hex-braced` | `.erl`, `.hrl`, `.pl`, `.pm`, `.t` |
| `powershell` | `.ps1`, `.psm1`, `.psd1` |
| `haskell` | `.hs` |
| `css` | `.css`, `.scss`, `.sass`, `.less` |
| `html` | `.html`, `.htm`, `.xhtml`, `.xml`, `.svg`, `.xsd`, `.xsl`, `.xslt`, `.wsdl`, `.resx`, `.plist`, `.md`, `.mdx`, `.markdown` |

### Custom extension mappings

Use `fileFormats` in the instance configuration to add a mapping or override a built-in mapping.

```js
const aes = create({
  cwd: process.cwd(),
  files: ['.'],
  fileFormats: {
    '.custom': 'UTF-16',
    'tmpl': 'unicode-braced'
  }
});
```

A leading dot is optional. Extensions are normalized to lowercase. The mapping value must be a supported format name or alias.

### Unknown extensions

In automatic mode, `encode()` and `repair()` skip files whose extensions have no configured mapping rather than guessing a syntax. To process such files, provide an explicit `format`, a finite `allowed` set, or a `fileFormats` entry.

`decode()` is different: it can auto-detect supported escape representations without relying on the source file's programming language or extension.

---

## File Processing

### Selecting files

Configure a single path or an array of paths:

```js
const aes = create({
  cwd: '/path/to/project',
  files: ['src', 'config/settings.json', 'README.md']
});
```

Paths are resolved relative to `cwd`. A directory is traversed recursively.

### Dry-run mode

Always preview a large or important file operation before writing:

```js
const preview = aes.encode({ dryRun: true, log: false });

for (const file of preview.files) {
  console.log(file.file, file.status, file.format, file.reason);
}
```

`dryRun: true` and `write: false` both prevent file modifications. A file that would be changed receives the `would-change` status. In the aggregate summary, `summary.changed` counts both actual changes and files that would change during a dry run; inspect each file's `status` to distinguish them.

### Backups

```js
const result = aes.encode({
  backup: true,
  log: false
});
```

Before replacing a changed file, the package creates a backup containing the original bytes. The first backup name is `<file>.bak`; if that name already exists, a numeric suffix is used, such as `.bak.1`.

Backups are not created during a dry run.

### File limits

The defaults are:

- Maximum file size: **20 MiB**.
- Maximum discovered files: **20,000**.

Override these limits explicitly when the workload requires it:

```js
const aes = create({
  cwd: process.cwd(),
  files: ['src'],
  maxFileSize: 5 * 1024 * 1024,
  maxFiles: 5000
});
```

Files that exceed the configured size limit are reported as errors and are not written.

### Ignored directories

The default directory exclusions are:

```text
.git
.hg
.svn
node_modules
.pnpm-store
.yarn
.venv
venv
__pycache__
.next
.nuxt
.turbo
.cache
coverage
.gradle
```

Replace or customize the list with `excludeDirs`:

```js
const aes = create({
  cwd: process.cwd(),
  files: ['.'],
  excludeDirs: ['node_modules', 'dist', '.git', 'vendor']
});
```

An operation-level `excludeDirs` replaces the instance list for that operation; it is not merged with the configured list.

### File handling safeguards

The file processor includes the following safeguards:

- Symbolic links are skipped rather than followed during discovery and processing.
- Files resolving outside the configured `cwd` are skipped.
- Duplicate paths are not processed repeatedly.
- Known binary extensions are skipped.
- Input is read as bounded UTF-8; invalid UTF-8 content is rejected rather than rewritten as text.
- File identity and metadata are checked before writing to detect changes made after reading.
- Changed content is written to a temporary file and then atomically renamed into place.
- Original file permissions are preserved for the replacement and backup where supported.
- Temporary files are cleaned up when a write fails.

These safeguards reduce accidental file damage; they are not a substitute for source control or an independent backup strategy.

### Common binary extensions skipped

The current binary-extension filter includes common archive, executable, media, font, image, database, and office-document formats, including:

`.7z`, `.apk`, `.apks`, `.avi`, `.bin`, `.bmp`, `.class`, `.db`, `.dll`, `.dylib`, `.exe`, `.flac`, `.gif`, `.gz`, `.ico`, `.jar`, `.jpeg`, `.jpg`, `.keystore`, `.m4a`, `.mkv`, `.mov`, `.mp3`, `.mp4`, `.pdf`, `.png`, `.pptx`, `.psd`, `.rar`, `.so`, `.sqlite`, `.sqlite3`, `.tar`, `.tgz`, `.ttf`, `.wasm`, `.webm`, `.webp`, `.woff`, `.woff2`, `.xlsx`, `.xz`, `.zip`, and other listed binary extensions.

The filter is extension-based. It is not a general-purpose binary file detector.

---

## Mojibake Repair

Mojibake occurs when text is decoded using the wrong character encoding. Some UTF-8 emoji bytes, for example, can appear as a sequence resembling `Ã°Å¸â€Â®` after an incorrect Windows-1252-style interpretation.

The repair engine is deliberately conservative. It attempts bounded reconstruction only when the damaged text can be mapped back to a valid UTF-8 sequence that yields a recognized emoji result.

### Basic retry

```js
const aes = create();

const output = aes.repairText('Ã°Å¸â€Â®', {
  retry: true
});

console.log(output);
// \u{1F52E}
```

### Retry options

`retry` accepts:

| Value | Behavior |
| --- | --- |
| `false`, `0`, or omitted | Do not attempt mojibake retry. |
| `true` | Retry with a maximum repair depth of 3. |
| Integer `1`â€“`5` | Set the retry depth. Values above 5 are capped at 5. |
| `{ attempts, maxAttempts }` | Set retry depth and the optional bounded search budget. |

The search budget defaults to **4,096** attempts. `maxAttempts` must be an integer between **64** and **20,000**. The equivalent top-level option is `maxRepairAttempts`.

```js
const output = aes.repairText('Ã°Å¸â€Â®', {
  retry: {
    attempts: 3,
    maxAttempts: 2048
  }
});
```

Retry can also be enabled through argument directives such as `--retry` or `--retry=3`.

### Ambiguous or irrecoverable text

The repair engine does not invent original content. For example, the following may represent information that has already been lost or does not identify a unique source character:

- `????`
- `` `` ``
- Replacement character `ï¿½` (U+FFFD)
- Square placeholder glyphs such as `â–¡` or `â– `
- Mojibake strings that produce multiple possible emoji reconstructions

Such sequences are reported as ambiguous or unresolved and left unchanged by automatic repair. A retry option does not make irrecoverable information recoverable.

### Explicit `repairMap`

When the original value is known independently, provide an exact replacement mapping:

```js
const output = aes.repairText('????', {
  repairMap: {
    '????': 'ðŸ”®'
  }
});

console.log(output);
// \u{1F52E}
```

`repairMap` rules:

- It must be a plain object mapping exact source strings to replacement strings.
- It supports at most 256 entries.
- Each source key must contain 1â€“128 characters.
- Each target value must contain at most 256 characters.
- Keys and values must contain well-formed Unicode; unpaired UTF-16 surrogates are rejected.
- Longer source keys are applied before shorter keys.

Only add a mapping when the correct replacement is known. A mapping is an explicit user instruction, not an inference by the repair engine.

### Repair reports

File-level `repair()` results include a `repair` report per file. Debug logs can also include:

- `repaired`: number of successful repairs.
- `attempts`: number of bounded reconstruction attempts used.
- `ambiguous`: unresolved or ambiguous entries, including reason details and candidate values when multiple candidates were found.

The aggregate result includes `mojibakeRepaired` and `unresolvedMojibake` counters.

---

## Configuration Reference

The following table documents the configuration and operation options declared by the package. Some settings are instance-level defaults; operation-level overrides are accepted where noted.

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `format` | `string` | Automatic/default | Preferred encoding format. Accepted on the instance and operations. |
| `encoding` | `string` | â€” | Instance-level alias for `format`. |
| `decodeFormat` | `string` | Auto-detect | Explicit input format for decoding stages. |
| `allowed` | `string`, array, `Set`, or `null` | All formats | Restricts the format set. `'all'`, `'*'`, or `null` enables all canonical formats. |
| `files` | `string` or `string[]` | `[]` | Paths to process in file operations. |
| `fileFormats` | object | Built-in extension map | Instance-level extension-to-format mapping; custom values override built-ins. |
| `cwd` | `string` | `process.cwd()` | Root directory used to resolve paths and enforce the processing boundary. |
| `args` | `string` or `string[]` | `[]` | Optional directives for debug, retry, and source-range exclusions. |
| `dryRun` | `boolean` | `false` | Preview file changes without writing. File-operation option. |
| `write` | `boolean` | `true` | Setting `false` enables dry-run behavior. File-operation option. |
| `backup` | `boolean` | `false` | Create an original-content backup before replacing a changed file. |
| `strict` | `boolean` | `false` | Throw an `AggregateError` after processing if one or more files fail. |
| `maxFileSize` | `number` | `20 MiB` | Maximum accepted file size in bytes. |
| `maxFiles` | `number` | `20,000` | Maximum discovered file count. |
| `excludeDirs` | `string` or `string[]` | Built-in exclusions | Directory names to ignore during recursive discovery. |
| `logger` | function | `console.log` | Receives logging and diagnostic values. |
| `log` | `boolean` | `true` | Suppresses accessor/catalog/result logging when set to `false`; debug metadata is also suppressed. |
| `extension` | `string` | `.js` for text helpers | Source extension used by text helpers when applying parser-aware exclusions. |
| `excludedRanges` | `{ start, end }[]` | `[]` | Explicit source ranges to leave unchanged during a text transformation. |
| `retry` | boolean, number, or object | `false` | Enables bounded mojibake reconstruction in repair operations. |
| `repairMap` | object | â€” | Exact source-to-target replacements used during repair. |
| `maxRepairAttempts` | `number` | `4096` | Retry-search budget; valid range is 64â€“20,000. |

### Configuration precedence

For encoding format selection, the practical precedence is:

1. Operation-level `format`.
2. An explicit instance-level `format`/`encoding`, unless a different operation-level allowed set is supplied.
3. The first entry in a finite `allowed` set.
4. Automatic file-extension mapping for file operations.
5. `unicode-braced` as the text-operation default.

For decoding, an explicit `decodeFormat` (or operation-level `format` on `decode`) selects the decoder. Otherwise, the configured finite `allowed` set is used; with no restriction, all canonical decoders are checked.

---

## Argument Directives

The `args` option accepts either a string or an array of strings. The parser recognizes the following directives.

| Directive | Description |
| --- | --- |
| `--debug` or `debug` | Enable structured debug output. |
| `--no-debug` | Disable debug output. |
| `--debug=false` | Disable debug output. `false`, `0`, `off`, and `no` are treated as false values. |
| `--retry` | Enable repair retry with the default retry depth of 3. |
| `--retry=3` | Set retry depth; the value is capped at 5. |
| `--no-retry` | Disable repair retry. |
| `--skipped comment` | Leave comments unchanged in supported source files. |
| `--skipped array` | Leave detected array literals unchanged in supported source files. |
| `--skipped=comment,array` | Set multiple skip targets in one directive. |
| `--skip-comment` | Shorthand for skipping comments. |
| `--skip-array` | Shorthand for skipping array literals. |

Example:

```js
const aes = create({
  cwd: process.cwd(),
  files: ['src'],
  args: [
    '--debug',
    '--skipped comment',
    '--skipped array',
    '--retry=3'
  ]
});

const result = aes.encode({ dryRun: true });
```

Comment and array exclusions are parser-aware and are applied only to the supported script/markup extensions. The current source scanner handles JavaScript/TypeScript-family files and selected HTML-family files; it is not a full compiler or language AST. For other file types, these skip directives do not provide language-aware parsing.

---

## Result Structure

File operations return an object with this general shape:

```js
{
  action: 'encode',
  format: 'surrogate',
  allowed: null,
  dryRun: false,
  requested: ['src'],
  files: [],
  summary: {
    total: 0,
    changed: 0,
    unchanged: 0,
    skipped: 0,
    errors: 0,
    placeholders: 0,
    mojibakeRepaired: 0,
    unresolvedMojibake: 0
  }
}
```

The shape above is illustrative; actual values depend on the operation and selected files.

### File statuses

| Status | Meaning |
| --- | --- |
| `changed` | The file was transformed and written. |
| `would-change` | The file differs after transformation, but dry-run mode prevented writing. |
| `unchanged` | No text change was needed. |
| `skipped` | The file was excluded, unsupported for automatic encoding/repair, outside the allowed root, a symbolic link, binary by extension, or otherwise not eligible. The `reason` field explains the skip. |
| `error` | The file could not be processed. The `error` field contains the error message. |

### File result fields

Depending on the status and action, a file entry can contain:

- `file`: requested or discovered path.
- `status`: one of the statuses above.
- `format`: selected format, `auto-detect`, or `null` where applicable.
- `formatSource`: why a format was selected, such as `options.format`, `extension:.js`, or `config.fileFormats:.custom`.
- `bytes`, `bytesBefore`, and `bytesAfter`: byte measurements.
- `emojisBefore` and `emojisAfter`: detected emoji counts.
- `placeholders`: placeholder count in the original input.
- `backup`: created backup path, when applicable.
- `reason`: skip reason, when applicable.
- `error`: error message, when applicable.
- `repair`: repair report for repair operations.

### Strict mode

By default, file-level failures are returned in the result and processing continues with later files. Set `strict: true` to throw an `AggregateError` after processing if any file has an error.

```js
try {
  const result = aes.encode({ strict: true, backup: true });
  console.log(result.summary);
} catch (error) {
  if (error instanceof AggregateError) {
    console.error(error.message);
    console.error(error.result);
  } else {
    throw error;
  }
}
```

The thrown aggregate error includes the completed file-operation result as `error.result`.

---

## Logging and Diagnostics

The default logger is `console.log`. Provide a custom logger to collect structured entries or route them to your own logging system.

```js
const logs = [];

const aes = create({
  logger(entry) {
    logs.push(entry);
  },
  args: ['--debug']
});

const output = aes.encodeText('ðŸ”®');
console.log(output);
console.log(logs);
```

Debug entries use package-specific `type` values, including:

- `@xof/aes:debug`
- `@xof/aes:debug:meta`
- `@xof/aes:debug:file`
- `@xof/aes:debug:summary`
- `@xof/aes:catalog`

Text debug metadata can report format selection, input/output character and byte counts, emoji counts, placeholder counts, and repair information. File debug metadata can additionally report file paths, format sources, change sizes, and short content hashes for before/after comparison.

Set `log: false` on an operation or accessor to suppress its normal logging. Use `--no-debug` to turn off debug metadata.

---

## TypeScript

The package includes `index.d.ts` declarations for the main entry point.

```ts
import create = require('@xof/aes');

const aes = create({
  format: 'surrogate',
  allowed: ['UTF-8', 'UTF-16']
});

const encoded: string = aes.encodeText('Hello ðŸ”®');
const decoded: string = aes.decodeText(encoded);

console.log(decoded);
```

The declarations include types for:

- Canonical formats and aliases.
- Instance and operation configuration.
- File operation results and summary counters.
- Debug accessors and nested string arrays.
- Format catalog metadata.
- Mojibake inspection and repair reports.

The project source is CommonJS-first. Use the import style supported by your TypeScript compiler configuration.

---

## Testing

Run the built-in Node.js test suite from the project root:

```bash
npm test
```

The package script runs:

```bash
node --test
```

The current test suite covers emoji segmentation, multilingual preservation, format aliases, format round-trips, decoder restrictions, nested arrays, parser exclusions, automatic file mappings, dry-run and backup behavior, invalid/binary/oversized files, path boundaries, atomic writes, and conservative mojibake repair.

The `test:coverage` script in the current package manifest also runs `node --test`; it does not currently add a separate coverage-instrumentation step.

---

## Limitations and Best Practices

1. **This is not encryption.** Escapes, Base64, percent encoding, and byte notation are reversible representations. They do not make content confidential.
2. **Use the syntax appropriate to the destination.** A format can be syntactically meaningful in one language or context and invalid in another.
3. **Review automatic file mappings.** Extension-based selection is a convenience, not a parser or compiler compatibility guarantee.
4. **Preview before writing.** Use `dryRun: true` before transforming a project directory.
5. **Keep backups or use version control.** `backup: true` is useful, but it should not be your only recovery mechanism.
6. **Do not expect recovery from information loss.** Question marks, replacement glyphs, and ambiguous mojibake may not contain enough information to restore the original emoji.
7. **Use `repairMap` only for confirmed values.** Exact mappings can replace arbitrary matching text; incorrect mappings can corrupt content.
8. **Respect text file boundaries.** File operations are designed for bounded UTF-8 text files. Binary files and invalid UTF-8 are not valid transformation targets.
9. **Unicode behavior depends partly on Node.js.** New emoji and segmentation behavior may vary with the runtime's Unicode data.
10. **Parser exclusions are not full syntax parsing.** Comment and array skipping is limited to the source types handled by the included scanner.

---

## License

This project is licensed under the **MIT License**. See [`LICENSE`](./LICENSE) for the complete license text.

---

<p align="center">
  <strong>Maintained as part of the XOF ecosystem.</strong>
</p>
