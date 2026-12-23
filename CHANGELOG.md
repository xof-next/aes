# Changelog

All notable changes to **@xof/aes** will be documented in this file.

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-23

### Added

- Added the initial public release of `@xof/aes`.
- Added a multilingual Unicode and emoji encoding/decoding toolkit for Node.js.
- Added CommonJS entry-point support through `index.js`.
- Added TypeScript declarations through `index.d.ts`.
- Added package subpath export for the supported format catalog at `@xof/aes/formats`.
- Added a configurable instance factory through `create(config)`.
- Added package version and format accessors.

### Encoding and Decoding

- Added emoji-aware text encoding while preserving surrounding text.
- Added decoding support for the package's registered escape and representation formats.
- Added format aliases and normalization to make supported formats easier to select.
- Added an allow-list mechanism for restricting which formats are accepted during decoding.
- Added an `all` format selection option for enabling all registered decoder formats.
- Added direct text helpers:
  - `encodeText()`
  - `decodeText()`
  - `repairText()`
- Added structured operations:
  - `encode()`
  - `decode()`
  - `repair()`
- Added format catalog inspection through `all()`.

### Supported Formats

- Added Unicode-braced escapes.
- Added UTF-16 surrogate-pair escapes.
- Added Python-style Unicode escapes.
- Added C-family universal character names.
- Added braced hexadecimal escapes.
- Added HTML/XML hexadecimal numeric character references.
- Added HTML decimal numeric character references.
- Added CSS hexadecimal escapes.
- Added URL percent-encoding.
- Added UTF-8 hexadecimal byte escapes.
- Added Unicode code-point notation.
- Added tagged UTF-8 Base64 representation.
- Added literal pass-through mode.
- Added octal byte escapes.
- Added binary byte representation.
- Added spaced hexadecimal byte representation.
- Added SQL Unicode escape representation.
- Added PowerShell Unicode escape representation.
- Added Haskell-style Unicode escapes.
- Added format metadata containing names, aliases, descriptions, examples, language contexts, and capabilities.

### Mojibake Inspection and Repair

- Added conservative mojibake inspection.
- Added repair attempts for supported recoverable emoji text corruption patterns.
- Added configurable retry behavior and bounded repair attempts.
- Added custom `repairMap` mappings for explicitly supplied text replacements.
- Added ambiguity reporting when multiple valid reconstructions are possible.
- Added unresolved-candidate reporting rather than silently guessing when a repair is ambiguous.
- Added repair metadata, including repair counts and attempt counts.

### Debugging and Inspection

- Added `inspect()` for examining text, detected emoji, placeholders, decoded output, and mojibake candidates.
- Added `debug()` for inspecting encoding, decoding, and repair output.
- Added `array()` for working with arrays of debug values.
- Added optional logging and custom logger support.
- Added structured operation summaries and per-file result metadata.

### File Processing

- Added recursive file processing for encoding, decoding, and repair operations.
- Added support for one or multiple input paths.
- Added configurable working directory handling through `cwd`.
- Added automatic format selection based on recognized file extensions.
- Added custom per-extension format mappings through `fileFormats`.
- Added configurable file extensions for processing.
- Added dry-run mode to preview changes without writing modified files.
- Added optional write control.
- Added optional backup creation before modifying files.
- Added configurable maximum file size and maximum file count.
- Added configurable directory exclusions.
- Added default exclusions for common version-control, dependency, cache, and build directories.
- Added binary-file extension safeguards to avoid processing common binary assets as text.
- Added file status reporting for changed, would-change, unchanged, skipped, and failed files.
- Added before-and-after byte counts and emoji/placeholder statistics where applicable.
- Added strict-mode configuration and per-file error reporting.

### Source-Aware Processing

- Added JavaScript-family source scanning for supported script extensions.
- Added optional exclusion of comments during source processing.
- Added optional exclusion of array literals during source processing.
- Added argument parsing for debug, retry, and skip controls.
- Added handling for quoted strings, template literals, regular-expression literals, and nested template expressions when identifying excluded source ranges.

### Validation and Compatibility

- Added validation for format names, aliases, allowed-format configuration, file paths, extension mappings, and repair options.
- Added Unicode well-formedness checks for custom repair mappings.
- Added bounded retry and file-processing limits.
- Set the minimum supported Node.js version to `>=18`.
- Added automated tests using the Node.js built-in test runner.

### Documentation and Distribution

- Added MIT licensing.
- Added package metadata for public npm distribution.
- Added package file inclusion rules for runtime source, declarations, tests, documentation, changelog, and license.
- Added npm scripts:
  - `npm test`
  - `npm run test:coverage`

---

[1.0.0]: https://github.com/xof-next/aes/releases/tag/v1.0.0