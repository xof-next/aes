'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { normalizeFormat, FORMATS, getFormatCatalog, getSupportedFormatNames } = require('./core/formats');
const { normalizeAllowed, allowedToArray, transformText, decodeEscapes } = require('./core/codec');
const { collectEmoji } = require('./core/emoji');
const { inspectMojibake } = require('./core/mojibake');
const { collectExcludedRanges, parseArgs, isScriptExtension, isHtmlExtension } = require('./parsers/javascript');

const version = require('../package.json').version;
const DEFAULT_MAX_FILE_SIZE = 20 * 1024 * 1024;
const DEFAULT_MAX_FILES = 20000;
const DEFAULT_IGNORED_DIRS = Object.freeze([
  '.git', '.hg', '.svn', 'node_modules', '.pnpm-store', '.yarn',
  '.venv', 'venv', '__pycache__', '.next', '.nuxt', '.turbo',
  '.cache', 'coverage', '.gradle'
]);
const BINARY_EXTENSIONS = new Set([
  '.7z', '.a', '.apk', '.apks', '.avi', '.bin', '.bmp', '.class', '.dat',
  '.bz2', '.db', '.dll', '.dylib', '.eot', '.exe', '.flac', '.gif', '.gz', '.ico',
  '.jar', '.jpeg', '.jpg', '.keystore', '.m4a', '.mkv', '.mov', '.mp3',
  '.mp4', '.o', '.otf', '.pdf', '.png', '.ppt', '.pptm', '.pptx', '.psd', '.rar',
  '.so', '.sqlite', '.sqlite3', '.tar', '.tgz', '.ttf', '.wasm', '.webm', '.webp',
  '.woff', '.woff2', '.xls', '.xlsm', '.xlsx', '.xz', '.zip', '.doc', '.docm', '.docx'
]);
const AUTO_FORMATS = Object.freeze({
  '.js': 'surrogate', '.cjs': 'surrogate', '.mjs': 'surrogate',
  '.ts': 'surrogate', '.cts': 'surrogate', '.mts': 'surrogate',
  '.jsx': 'surrogate', '.tsx': 'surrogate',
  '.json': 'surrogate', '.jsonc': 'surrogate', '.json5': 'surrogate',
  '.jsonl': 'surrogate', '.ndjson': 'surrogate', '.ipynb': 'surrogate',
  '.jsonld': 'surrogate', '.geojson': 'surrogate',
  '.clj': 'surrogate', '.cljs': 'surrogate', '.cljc': 'surrogate', '.edn': 'surrogate',
  '.java': 'surrogate', '.kt': 'surrogate', '.kts': 'surrogate',
  '.cs': 'surrogate', '.fs': 'surrogate', '.fsx': 'surrogate',
  '.scala': 'surrogate', '.sc': 'surrogate', '.groovy': 'surrogate',
  '.gradle': 'surrogate', '.properties': 'surrogate',
  '.py': 'python', '.pyw': 'python', '.pyi': 'python', '.pyx': 'python',
  '.r': 'python',
  '.go': 'c-universal', '.c': 'c-universal', '.h': 'c-universal',
  '.cc': 'c-universal', '.cpp': 'c-universal', '.cxx': 'c-universal',
  '.hpp': 'c-universal', '.hxx': 'c-universal',
  '.mm': 'c-universal',
  '.rs': 'unicode-braced', '.rb': 'unicode-braced', '.rake': 'unicode-braced',
  '.gemspec': 'unicode-braced', '.php': 'unicode-braced', '.phtml': 'unicode-braced',
  '.swift': 'unicode-braced', '.dart': 'unicode-braced', '.lua': 'unicode-braced',
  '.ex': 'unicode-braced', '.exs': 'unicode-braced', '.cr': 'unicode-braced',
  '.jl': 'python', '.toml': 'python', '.proto': 'python',
  '.yaml': 'python', '.yml': 'python', '.tf': 'python', '.hcl': 'python',
  '.erl': 'hex-braced', '.hrl': 'hex-braced',
  '.pl': 'hex-braced', '.pm': 'hex-braced', '.t': 'hex-braced',
  '.ps1': 'powershell', '.psm1': 'powershell', '.psd1': 'powershell',
  '.hs': 'haskell',
  '.css': 'css', '.scss': 'css', '.sass': 'css', '.less': 'css',
  '.html': 'html', '.htm': 'html', '.xhtml': 'html', '.xml': 'html', '.svg': 'html',
  '.xsd': 'html', '.xsl': 'html', '.xslt': 'html', '.wsdl': 'html', '.resx': 'html', '.plist': 'html',
  '.md': 'html', '.mdx': 'html', '.markdown': 'html',
  '.txt': 'unicode-braced', '.text': 'unicode-braced', '.log': 'unicode-braced', '.rst': 'unicode-braced',
  '.csv': 'unicode-braced', '.tsv': 'unicode-braced', '.adoc': 'unicode-braced'
});

const PLACEHOLDER_PATTERN = /[\uFFFD\u25A1\u25A0\u25FB-\u25FE]/g;

function normalizeFiles(files) {
  if (files == null) return [];
  const values = Array.isArray(files) ? files : [files];
  return values.map((file) => {
    if (typeof file !== 'string' || !file.trim()) {
      throw new TypeError('Every item in "files" must be a non-empty path string.');
    }
    return file.trim();
  });
}

function normalizeStringArray(value, fallback) {
  if (value == null) return [...fallback];
  const values = Array.isArray(value) ? value : [value];
  return values.map((entry) => {
    if (typeof entry !== 'string' || !entry.trim()) {
      throw new TypeError('Every exclusion directory must be a non-empty string.');
    }
    return entry.trim();
  });
}

function normalizeFileFormats(value) {
  if (value == null) return Object.freeze({});
  if (typeof value !== 'object' || Array.isArray(value) || value instanceof Map) {
    throw new TypeError('\"fileFormats\" must be an object mapping file extensions to escape formats.');
  }

  const formats = {};
  for (const [rawExtension, rawFormat] of Object.entries(value)) {
    if (typeof rawExtension !== 'string' || !rawExtension.trim()) {
      throw new TypeError('Every fileFormats key must be a non-empty extension.');
    }
    if (typeof rawFormat !== 'string' || !rawFormat.trim()) {
      throw new TypeError(`File format for \"${rawExtension}\" must be a non-empty format string.`);
    }
    const trimmed = rawExtension.trim().toLowerCase();
    const extension = trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
    if (!/^\.[a-z0-9][a-z0-9._-]*$/.test(extension)) {
      throw new TypeError(`Invalid file extension in fileFormats: \"${rawExtension}\".`);
    }
    formats[extension] = normalizeFormat(rawFormat);
  }

  return Object.freeze(formats);
}

function countPlaceholders(value) {
  return (String(value).match(PLACEHOLDER_PATTERN) || []).length;
}

function countEmoji(value) {
  return collectEmoji(String(value)).length;
}

function hashText(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex').slice(0, 16);
}

function flattenStrings(value, output = []) {
  if (typeof value === 'string') output.push(value);
  else if (Array.isArray(value)) value.forEach((entry) => flattenStrings(entry, output));
  return output;
}

function aggregateTextStats(value) {
  const values = flattenStrings(value);
  return values.reduce((stats, text) => {
    stats.items += 1;
    stats.characters += text.length;
    stats.bytes += Buffer.byteLength(text, 'utf8');
    stats.emojis += countEmoji(text);
    stats.placeholders += countPlaceholders(text);
    return stats;
  }, { items: 0, characters: 0, bytes: 0, emojis: 0, placeholders: 0 });
}

function safeLog(logger, value) {
  try {
    logger(value);
  } catch {}
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function relativeDisplayPath(file, cwd) {
  const relative = path.relative(cwd, file);
  return relative || '.';
}

function walkDirectory(directory, root, output, ignoredDirectories, maxFiles) {
  const pending = [directory];
  let examinedEntries = 0;
  const maxExaminedEntries = Math.max(maxFiles, Math.min(maxFiles * 8, 1_000_000));
  while (pending.length > 0) {
    const currentDirectory = pending.pop();
    let realDirectory;
    try {
      const directoryStat = fs.lstatSync(currentDirectory);
      if (!directoryStat.isDirectory() || directoryStat.isSymbolicLink()) continue;
      realDirectory = fs.realpathSync(currentDirectory);
    } catch {
      continue;
    }
    if (!isInside(root, realDirectory)) continue;
    const entries = fs.readdirSync(realDirectory, { withFileTypes: true });
    for (const entry of entries) {
      examinedEntries += 1;
      if (examinedEntries > maxExaminedEntries) {
        throw new Error(`File discovery exceeded the safe directory-entry limit (${maxExaminedEntries}).`);
      }
      const absolute = path.join(realDirectory, entry.name);
      if (entry.isSymbolicLink()) {
        if (output.length >= maxFiles) throw new Error(`File discovery exceeded maxFiles (${maxFiles}).`);
        output.push({ file: relativeDisplayPath(absolute, root), absolute, skipReason: 'symbolic-link' });
      } else if (entry.isDirectory()) {
        if (!ignoredDirectories.has(entry.name)) pending.push(absolute);
      } else if (entry.isFile()) {
        if (output.length >= maxFiles) throw new Error(`File discovery exceeded maxFiles (${maxFiles}).`);
        output.push({ file: relativeDisplayPath(absolute, root), absolute });
      }
    }
  }
}

function expandFileInputs(files, cwd, maxFiles, ignoredDirectories) {
  const output = [];
  for (const requested of files) {
    const absolute = path.resolve(cwd, requested);
    let stat;
    try {
      stat = fs.lstatSync(absolute);
    } catch (error) {
      output.push({ file: requested, absolute, error: error.message });
      continue;
    }
    if (stat.isSymbolicLink()) {
      output.push({ file: requested, absolute, skipReason: 'symbolic-link' });
    } else if (stat.isDirectory()) {
      walkDirectory(absolute, cwd, output, ignoredDirectories, maxFiles);
    } else if (stat.isFile()) {
      output.push({ file: requested, absolute });
    } else {
      output.push({ file: requested, absolute, skipReason: 'not-regular-file' });
    }
    if (output.length > maxFiles) {
      throw new Error(`File discovery exceeded maxFiles (${maxFiles}).`);
    }
  }

  const unique = [];
  const seen = new Set();
  for (const item of output) {
    const key = path.resolve(item.absolute);
    if (seen.has(key)) {
      unique.push({ ...item, skipReason: item.skipReason || 'duplicate-path' });
    } else {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}

function sameFileObject(left, right) {
  return Boolean(left && right && left.dev === right.dev && left.ino === right.ino);
}

function sameFileVersion(left, right) {
  return sameFileObject(left, right) && left.size === right.size && left.mtimeMs === right.mtimeMs && left.ctimeMs === right.ctimeMs;
}

function assertUnchangedRegularFile(file, expectedStat) {
  const current = fs.lstatSync(file);
  if (current.isSymbolicLink() || !current.isFile() || !sameFileVersion(current, expectedStat)) {
    throw new Error('File identity or contents changed during processing; refusing to overwrite.');
  }
  return current;
}

function readBoundedFile(fd, maxBytes) {
  const chunks = [];
  let total = 0;
  while (total <= maxBytes) {
    const remaining = maxBytes + 1 - total;
    const chunk = Buffer.allocUnsafe(Math.min(64 * 1024, remaining));
    const bytesRead = fs.readSync(fd, chunk, 0, chunk.length, null);
    if (bytesRead === 0) break;
    chunks.push(chunk.subarray(0, bytesRead));
    total += bytesRead;
    if (total > maxBytes) {
      throw new Error(`File exceeds maxFileSize (${maxBytes} bytes).`);
    }
  }
  return Buffer.concat(chunks, total);
}

function readUtf8File(file, maxBytes, discoveredStat) {
  const noFollow = fs.constants.O_NOFOLLOW || 0;
  const fd = fs.openSync(file, fs.constants.O_RDONLY | noFollow);
  try {
    const openedStat = fs.fstatSync(fd);
    if (!openedStat.isFile()) throw new Error('Only regular files can be processed.');
    const pathStat = fs.lstatSync(file);
    if (pathStat.isSymbolicLink() || !sameFileVersion(pathStat, openedStat)
      || (discoveredStat && !sameFileVersion(discoveredStat, openedStat))) {
      throw new Error('File was replaced or modified during discovery; file was not modified.');
    }
    if (openedStat.size > maxBytes) {
      throw new Error(`File exceeds maxFileSize (${maxBytes} bytes).`);
    }

    const buffer = readBoundedFile(fd, maxBytes);
    const afterReadStat = fs.fstatSync(fd);
    if (!sameFileVersion(openedStat, afterReadStat)) {
      throw new Error('File changed while being read; file was not modified.');
    }
    if (buffer.length > maxBytes) {
      throw new Error(`File exceeds maxFileSize (${maxBytes} bytes).`);
    }
    if (buffer.includes(0)) throw new Error('Binary file detected; file was not modified.');

    let content;
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
      content = decoder.decode(buffer);
    } catch {
      throw new Error('File is not valid UTF-8; file was not modified.');
    }
    return { content, buffer, bytes: buffer.length, stat: afterReadStat };
  } finally {
    fs.closeSync(fd);
  }
}

function createBackup(file, originalBuffer, sourceStat) {
  assertUnchangedRegularFile(file, sourceStat);
  let backup = `${file}.bak`;
  let suffix = 1;
  let fd;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      fd = fs.openSync(backup, 'wx', sourceStat.mode & 0o777);
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      backup = `${file}.bak.${suffix++}`;
    }
  }
  if (fd == null) throw new Error('Could not allocate a unique backup file name.');
  try {
    fs.writeFileSync(fd, originalBuffer);
    fs.fchmodSync(fd, sourceStat.mode & 0o777);
    fs.fsyncSync(fd);
  } catch (error) {
    try { fs.unlinkSync(backup); } catch {}
    throw error;
  } finally {
    fs.closeSync(fd);
  }
  return backup;
}

function atomicWrite(file, content, sourceStat) {
  assertUnchangedRegularFile(file, sourceStat);
  const temporary = path.join(
    path.dirname(file),
    `.${path.basename(file)}.aes-${process.pid}-${crypto.randomBytes(12).toString('hex')}.tmp`
  );
  let fd;
  try {
    fd = fs.openSync(temporary, 'wx', sourceStat.mode & 0o777);
    fs.writeFileSync(fd, content, 'utf8');
    fs.fchmodSync(fd, sourceStat.mode & 0o777);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    assertUnchangedRegularFile(file, sourceStat);
    fs.renameSync(temporary, file);
    try {
      const directoryFd = fs.openSync(path.dirname(file), fs.constants.O_RDONLY);
      try { fs.fsyncSync(directoryFd); } finally { fs.closeSync(directoryFd); }
    } catch {}
  } catch (error) {
    if (fd != null) {
      try { fs.closeSync(fd); } catch {}
    }
    try { fs.unlinkSync(temporary); } catch {}
    throw error;
  }
}

function create(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('AES create(config) expects a configuration object.');
  }

  const allowed = normalizeAllowed(config.allowed);
  const configHasFormat = config.format != null || config.encoding != null;
  const configuredFormat = configHasFormat
    ? normalizeFormat(config.format ?? config.encoding)
    : (allowed ? allowed.values().next().value : 'unicode-braced');

  if (allowed && !allowed.has(configuredFormat)) {
    throw new TypeError(`Configured format "${configuredFormat}" is not present in allowed formats.`);
  }

  const maxFiles = Number.isInteger(config.maxFiles) && config.maxFiles > 0
    ? config.maxFiles
    : DEFAULT_MAX_FILES;
  const customFileFormats = normalizeFileFormats(config.fileFormats);
  const baseFileFormats = Object.freeze({ ...AUTO_FORMATS, ...customFileFormats });
  const base = {
    format: configuredFormat,
    formatExplicit: configHasFormat || Boolean(allowed),
    autoFormat: !configHasFormat && !allowed,
    allowed,
    files: normalizeFiles(config.files),
    args: Array.isArray(config.args) ? [...config.args] : (config.args == null ? [] : [config.args]),
    cwd: path.resolve(config.cwd || process.cwd()),
    maxFileSize: Number.isFinite(config.maxFileSize) && config.maxFileSize > 0
      ? Math.floor(config.maxFileSize)
      : DEFAULT_MAX_FILE_SIZE,
    maxFiles,
    ignoredDirectories: new Set(normalizeStringArray(config.excludeDirs, DEFAULT_IGNORED_DIRS)),
    fileFormats: baseFileFormats,
    customFileFormats,
    logger: typeof config.logger === 'function' ? config.logger : console.log
  };

  function getEffectiveFiles(overrides) {
    return normalizeFiles(overrides.files === undefined ? base.files : overrides.files);
  }

  function getEffectiveArgs(overrides) {
    return parseArgs(overrides.args === undefined ? base.args : overrides.args);
  }

  function getEffectiveAllowed(overrides) {
    return normalizeAllowed(overrides.allowed === undefined ? base.allowed : overrides.allowed);
  }

  function chooseFormat(overrides = {}, fileExtension = null, allowedFormats = getEffectiveAllowed(overrides)) {
    if (overrides.format != null) {
      const selected = normalizeFormat(overrides.format);
      if (allowedFormats && !allowedFormats.has(selected)) {
        throw new TypeError(`Format "${selected}" is not included in allowed formats.`);
      }
      return { format: selected, source: 'options.format' };
    }

    if (base.formatExplicit && (overrides.allowed === undefined || overrides.allowed === null)) {
      if (allowedFormats && !allowedFormats.has(base.format)) {
        throw new TypeError(`Configured format "${base.format}" is not included in allowed formats.`);
      }
      return { format: base.format, source: allowedFormats ? 'config.allowed' : 'config.format' };
    }

    if (allowedFormats) {
      const selected = allowedFormats.values().next().value;
      return { format: selected, source: 'allowed:first' };
    }

    if (fileExtension && base.fileFormats[fileExtension]) {
      const source = Object.prototype.hasOwnProperty.call(base.customFileFormats, fileExtension)
        ? `config.fileFormats:${fileExtension}`
        : `extension:${fileExtension}`;
      return { format: base.fileFormats[fileExtension], source };
    }

    if (fileExtension) return { format: null, source: 'unsupported-extension' };
    return { format: 'unicode-braced', source: 'default' };
  }

  function createTextOptions(overrides = {}, extension = '.js') {
    const selected = chooseFormat(overrides);
    const allowedFormats = getEffectiveAllowed(overrides);
    const args = getEffectiveArgs(overrides);
    return {
      format: selected.format || base.format,
      formatSource: selected.source,
      allowedFormats: allowedToArray(allowedFormats),
      skipComments: args.skipComments,
      skipArrays: args.skipArrays,
      debug: args.debug,
      extension
    };
  }

  function buildRanges(source, extension, args) {
    if (!args.skipComments && !args.skipArrays) return [];
    const supported = isScriptExtension(extension) || isHtmlExtension(extension);
    if (!supported) return [];
    return collectExcludedRanges(source, {
      skipComments: args.skipComments,
      skipArrays: args.skipArrays
    });
  }

  function transformOneText(value, action, overrides = {}) {
    const source = String(value);
    const options = createTextOptions(overrides, overrides.extension || '.js');
    const args = getEffectiveArgs(overrides);
    const ranges = Array.isArray(overrides.excludedRanges)
      ? overrides.excludedRanges
      : buildRanges(source, options.extension, args);
    const decodeFormat = overrides.decodeFormat ?? (action === 'decode' && overrides.format != null ? overrides.format : undefined);

    if (decodeFormat != null) {
      const normalizedDecodeFormat = normalizeFormat(decodeFormat);
      const allowedFormats = getEffectiveAllowed(overrides);
      if (allowedFormats && !allowedFormats.has(normalizedDecodeFormat)) {
        throw new TypeError(`Decode format "${normalizedDecodeFormat}" is not included in allowed formats.`);
      }
    }

    return transformText(source, action, {
      format: options.format,
      allowedFormats: options.allowedFormats,
      excludedRanges: ranges,
      decodeFormat,
      retry: overrides.retry === undefined ? args.retry : overrides.retry,
      repairMap: overrides.repairMap,
      maxRepairAttempts: overrides.maxRepairAttempts,
      repairReport: overrides.repairReport
    });
  }

  function emitTextDebug(action, input, output, options, overrides = {}, repairReport = null) {
    if (!options.debug || overrides.log === false) return;
    const before = aggregateTextStats(input);
    const after = aggregateTextStats(output);
    const logger = typeof overrides.logger === 'function' ? overrides.logger : base.logger;
    safeLog(logger, {
      type: '@xof/aes:debug',
      action,
      format: options.format,
      formatSource: options.formatSource,
      allowed: options.allowedFormats,
      input: before,
      output: after,
      changes: {
        changed: JSON.stringify(input) !== JSON.stringify(output),
        characters: after.characters - before.characters,
        bytes: after.bytes - before.bytes,
        emojisBefore: before.emojis,
        emojisAfter: after.emojis,
        emojiDelta: after.emojis - before.emojis,
        placeholders: before.placeholders
      },
      ...(action === 'repair' ? {
        repair: {
          ...repairReport,
          mojibake: Array.isArray(input)
            ? flattenStrings(input).map((value) => inspectMojibake(value))
            : inspectMojibake(String(input))
        }
      } : {})
    });
  }

  function runText(action, value, overrides = {}) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new TypeError(`${action}Text(value, options) expects an options object.`);
    }
    const repairReport = { repaired: 0, attempts: 0, ambiguous: [] };
    const operationOptions = { ...overrides, repairReport };
    const output = transformOneText(value, action, operationOptions);
    const options = createTextOptions(overrides, overrides.extension || '.js');
    emitTextDebug(action, String(value), output, options, overrides, repairReport);
    return output;
  }

  function runFiles(action, overrides = {}) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new TypeError(`${action}(options) expects an options object.`);
    }

    const requestedFiles = getEffectiveFiles(overrides);
    const args = getEffectiveArgs(overrides);
    const allowedFormats = getEffectiveAllowed(overrides);
    const requestedCwd = path.resolve(overrides.cwd || base.cwd);
    const cwd = fs.realpathSync(requestedCwd);
    const retry = overrides.retry === undefined ? args.retry : overrides.retry;
    const maxFileSize = Number.isFinite(overrides.maxFileSize) && overrides.maxFileSize > 0
      ? Math.floor(overrides.maxFileSize)
      : base.maxFileSize;
    const maxFiles = Number.isInteger(overrides.maxFiles) && overrides.maxFiles > 0
      ? overrides.maxFiles
      : base.maxFiles;
    const dryRun = overrides.dryRun === true || overrides.write === false;
    const backup = overrides.backup === true;
    const strict = overrides.strict === true;
    const decodeFormat = overrides.decodeFormat ?? (action === 'decode' && overrides.format != null ? overrides.format : undefined);
    const logger = typeof overrides.logger === 'function' ? overrides.logger : base.logger;
    const ignoredDirectories = overrides.excludeDirs === undefined
      ? base.ignoredDirectories
      : new Set(normalizeStringArray(overrides.excludeDirs, []));
    const fileInputs = expandFileInputs(requestedFiles, cwd, maxFiles, ignoredDirectories);

    const resultFormat = overrides.format != null
      ? normalizeFormat(overrides.format)
      : (allowedFormats ? allowedFormats.values().next().value : base.format);
    const result = {
      action,
      format: resultFormat,
      allowed: allowedToArray(allowedFormats),
      dryRun,
      requested: [...requestedFiles],
      files: [],
      summary: {
        total: fileInputs.length,
        changed: 0,
        unchanged: 0,
        skipped: 0,
        errors: 0,
        placeholders: 0,
        mojibakeRepaired: 0,
        unresolvedMojibake: 0
      }
    };

    if (args.debug && overrides.log !== false) {
      safeLog(logger, {
        type: '@xof/aes:debug:meta',
        version,
        action,
        cwd,
        requested: [...requestedFiles],
        discoveredFiles: fileInputs.length,
        fileFormats: { ...base.fileFormats },
        format: result.format,
        formatSelection: overrides.format != null ? 'options.format' : (allowedFormats ? 'allowed:first' : (base.autoFormat ? 'language-auto' : 'config')),
        allowed: result.allowed,
        decode: decodeFormat || (allowedFormats ? 'allowed-formats' : 'auto-detect'),
        dryRun,
        maxFileSize,
        maxFiles,
        retry: action === 'repair' ? retry : false,
        maxRepairAttempts: overrides.maxRepairAttempts || 4096
      });
    }

    const visited = new Set();

    for (const input of fileInputs) {
      const requestedPath = input.file;
      if (input.error) {
        const entry = { file: requestedPath, status: 'error', error: input.error };
        result.files.push(entry);
        result.summary.errors += 1;
        if (args.debug && overrides.log !== false) safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
        continue;
      }
      if (input.skipReason) {
        const entry = { file: requestedPath, status: 'skipped', reason: input.skipReason };
        result.files.push(entry);
        result.summary.skipped += 1;
        if (args.debug && overrides.log !== false) safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
        continue;
      }

      try {
        const absolute = path.resolve(input.absolute);
        if (!isInside(cwd, absolute)) {
          const entry = { file: requestedPath, status: 'skipped', reason: 'outside-cwd' };
          result.files.push(entry);
          result.summary.skipped += 1;
          if (args.debug && overrides.log !== false) safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
          continue;
        }

        const stat = fs.lstatSync(absolute);
        if (stat.isSymbolicLink() || !stat.isFile()) {
          const entry = { file: requestedPath, status: 'skipped', reason: stat.isSymbolicLink() ? 'symbolic-link' : 'not-regular-file' };
          result.files.push(entry);
          result.summary.skipped += 1;
          if (args.debug && overrides.log !== false) safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
          continue;
        }

        const realPath = fs.realpathSync(absolute);
        if (!isInside(cwd, realPath)) {
          const entry = { file: requestedPath, status: 'skipped', reason: 'outside-cwd-realpath' };
          result.files.push(entry);
          result.summary.skipped += 1;
          if (args.debug && overrides.log !== false) safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
          continue;
        }
        if (visited.has(realPath)) {
          const entry = { file: requestedPath, status: 'skipped', reason: 'duplicate-path' };
          result.files.push(entry);
          result.summary.skipped += 1;
          if (args.debug && overrides.log !== false) safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
          continue;
        }
        visited.add(realPath);

        const extension = path.extname(realPath).toLowerCase();
        if (BINARY_EXTENSIONS.has(extension)) {
          const entry = { file: requestedPath, status: 'skipped', reason: 'binary-extension' };
          result.files.push(entry);
          result.summary.skipped += 1;
          if (args.debug && overrides.log !== false) safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
          continue;
        }

        const selected = chooseFormat(overrides, extension, allowedFormats);
        if ((action === 'encode' || action === 'repair') && !selected.format) {
          const entry = {
            file: requestedPath,
            status: 'skipped',
            reason: `unsupported-extension:${extension || '[no-extension]'}`
          };
          result.files.push(entry);
          result.summary.skipped += 1;
          if (args.debug && overrides.log !== false) {
            safeLog(logger, {
              type: '@xof/aes:debug:file', action, format: null,
              formatSource: selected.source, ...entry
            });
          }
          continue;
        }

        const loaded = readUtf8File(realPath, maxFileSize, stat);
        const ranges = (isScriptExtension(extension) || isHtmlExtension(extension))
          ? collectExcludedRanges(loaded.content, {
            skipComments: args.skipComments,
            skipArrays: args.skipArrays
          })
          : [];
        const normalizedDecodeFormat = decodeFormat == null ? undefined : normalizeFormat(decodeFormat);
        if (normalizedDecodeFormat && allowedFormats && !allowedFormats.has(normalizedDecodeFormat)) {
          throw new TypeError(`Decode format "${normalizedDecodeFormat}" is not included in allowed formats.`);
        }

        const repairReport = { repaired: 0, attempts: 0, ambiguous: [] };
        const transformed = transformText(loaded.content, action, {
          format: selected.format || base.format,
          allowedFormats: allowedToArray(allowedFormats),
          excludedRanges: ranges,
          decodeFormat: normalizedDecodeFormat,
          retry,
          repairMap: overrides.repairMap,
          maxRepairAttempts: overrides.maxRepairAttempts,
          repairReport
        });
        result.summary.mojibakeRepaired += repairReport.repaired;
        result.summary.unresolvedMojibake += repairReport.ambiguous.length;
        const placeholders = countPlaceholders(loaded.content);
        result.summary.placeholders += placeholders;
        const beforeEmoji = countEmoji(loaded.content);
        const afterEmoji = countEmoji(transformed);

        if (transformed === loaded.content) {
          const entry = {
            file: requestedPath,
            status: 'unchanged',
            format: action === 'decode' && !decodeFormat ? 'auto-detect' : selected.format,
            formatSource: selected.source,
            bytes: loaded.bytes,
            emojisBefore: beforeEmoji,
            emojisAfter: afterEmoji,
            placeholders,
            ...(action === 'repair' ? { repair: repairReport } : {})
          };
          result.files.push(entry);
          result.summary.unchanged += 1;
          if (args.debug && overrides.log !== false) {
            safeLog(logger, {
              type: '@xof/aes:debug:file', action,
              changes: { changed: false, bytes: 0, emojisBefore: beforeEmoji, emojisAfter: afterEmoji },
              hashBefore: hashText(loaded.content), hashAfter: hashText(transformed),
              ...entry
            });
          }
          continue;
        }

        let backupPath;
        if (!dryRun) {
          if (backup) backupPath = createBackup(realPath, loaded.buffer, loaded.stat);
          atomicWrite(realPath, transformed, loaded.stat);
        }

        const entry = {
          file: requestedPath,
          status: dryRun ? 'would-change' : 'changed',
          format: action === 'decode' && !decodeFormat ? 'auto-detect' : selected.format,
          formatSource: selected.source,
          bytesBefore: loaded.bytes,
          bytesAfter: Buffer.byteLength(transformed, 'utf8'),
          emojisBefore: beforeEmoji,
          emojisAfter: afterEmoji,
          placeholders,
          ...(action === 'repair' ? { repair: repairReport } : {}),
          ...(backupPath ? { backup: backupPath } : {})
        };
        result.files.push(entry);
        result.summary.changed += 1;

        if (args.debug && overrides.log !== false) {
          safeLog(logger, {
            type: '@xof/aes:debug:file',
            action,
            format: entry.format,
            formatSource: selected.source,
            allowed: result.allowed,
            changes: {
              changed: true,
              bytes: entry.bytesAfter - entry.bytesBefore,
              emojisBefore: beforeEmoji,
              emojisAfter: afterEmoji,
              emojiDelta: afterEmoji - beforeEmoji
            },
            hashBefore: hashText(loaded.content),
            hashAfter: hashText(transformed),
            ...entry
          });
        }
      } catch (error) {
        const entry = {
          file: requestedPath,
          status: 'error',
          error: error && error.message ? error.message : String(error)
        };
        result.files.push(entry);
        result.summary.errors += 1;
        if (args.debug && overrides.log !== false) {
          safeLog(logger, { type: '@xof/aes:debug:file', action, ...entry });
        }
      }
    }

    if (args.debug && overrides.log !== false) {
      safeLog(logger, {
        type: '@xof/aes:debug:summary',
        action,
        ...result.summary,
        dryRun
      });
    }

    if (strict && result.summary.errors > 0) {
      const error = new AggregateError(
        result.files.filter((entry) => entry.status === 'error').map((entry) => new Error(`${entry.file}: ${entry.error}`)),
        `AES ${action} failed for ${result.summary.errors} file(s).`
      );
      error.result = result;
      throw error;
    }

    return result;
  }

  function cloneDebugValue(value) {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return Object.freeze(value.map(cloneDebugValue));
    throw new TypeError('Debug values must be strings or nested arrays of strings.');
  }

  function transformDebugValue(value, action, options) {
    if (Array.isArray(value)) return value.map((entry) => transformDebugValue(entry, action, options));
    return transformOneText(value, action, options);
  }

  function debugAccessor(input) {
    const value = cloneDebugValue(input);
    const makeResult = (action, options = {}) => {
      if (!options || typeof options !== 'object' || Array.isArray(options)) {
        throw new TypeError('Debug options must be an object.');
      }
      const repairReport = { repaired: 0, attempts: 0, ambiguous: [] };
      const operationOptions = { ...options, repairReport };
      const output = transformDebugValue(value, action, operationOptions);
      const selected = createTextOptions(options, options.extension || '.js');
      if (options.log !== false) {
        const logger = typeof options.logger === 'function' ? options.logger : base.logger;
        safeLog(logger, output);
      }
      emitTextDebug(action, value, output, selected, options, repairReport);
      return output;
    };

    return Object.freeze({
      encode(options = {}) { return makeResult('encode', options); },
      decode(options = {}) { return makeResult('decode', options); },
      repair(options = {}) { return makeResult('repair', options); },
      value
    });
  }

  function formatAccessor(formatName) {
    const format = normalizeFormat(formatName);
    const runAndLog = (action, options = {}) => {
      const result = runFiles(action, {
        ...options,
        format,
        ...(action === 'decode' ? { decodeFormat: format } : {})
      });
      if (options.log !== false) {
        const logger = typeof options.logger === 'function' ? options.logger : base.logger;
        safeLog(logger, result);
      }
      return result;
    };

    return Object.freeze({
      encode(options = {}) { return runAndLog('encode', options); },
      decode(options = {}) { return runAndLog('decode', options); },
      repair(options = {}) { return runAndLog('repair', options); },
      format
    });
  }

  function listAll(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('aes.all(options) expects an options object.');
    }
    const listing = Object.freeze({
      package: '@xof/aes',
      version,
      actions: Object.freeze({
        encode: 'Encode emoji graphemes using the selected format.',
        decode: 'Decode supported escape representations into Unicode emoji.',
        repair: 'Decode, retry safe mojibake repair, then encode to the selected format.',
        array: 'Debug-transform nested arrays of strings without flattening.',
        inspect: 'Inspect emoji, placeholders, and mojibake candidates.'
      }),
      formats: getFormatCatalog()
    });
    if (options.log !== false) {
      const logger = typeof options.logger === 'function' ? options.logger : base.logger;
      safeLog(logger, { type: '@xof/aes:catalog', ...listing });
    }
    return listing;
  }

  const api = {
    all(options = {}) { return listAll(options); },
    encode(options = {}) { return runFiles('encode', options); },
    decode(options = {}) { return runFiles('decode', options); },
    repair(options = {}) { return runFiles('repair', options); },
    encodeText(value, options = {}) { return runText('encode', value, options); },
    decodeText(value, options = {}) { return runText('decode', value, options); },
    repairText(value, options = {}) { return runText('repair', value, options); },
    debug(value) { return debugAccessor(value); },
    array(values) {
      if (!Array.isArray(values)) throw new TypeError('aes.array(values) expects an array.');
      return debugAccessor(values);
    },
    inspect(value) {
      const text = String(value);
      return {
        value: text,
        emojis: collectEmoji(text),
        placeholders: countPlaceholders(text),
        decoded: decodeEscapes(text, { allowedFormats: allowedToArray(base.allowed) }),
        mojibake: inspectMojibake(text)
      };
    },
    getConfig() {
      return Object.freeze({
        format: base.format,
        allowed: base.allowed ? Object.freeze(allowedToArray(base.allowed)) : null,
        files: Object.freeze([...base.files]),
        args: Object.freeze([...base.args]),
        cwd: base.cwd,
        maxFileSize: base.maxFileSize,
        maxFiles: base.maxFiles,
        excludeDirs: Object.freeze([...base.ignoredDirectories]),
        fileFormats: Object.freeze({ ...base.fileFormats })
      });
    },
    get formats() { return FORMATS; },
    get version() { return version; }
  };

  return new Proxy(api, {
    get(target, property, receiver) {
      if (typeof property === 'symbol') return Reflect.get(target, property, receiver);
      if (Object.prototype.hasOwnProperty.call(target, property)) {
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      }

      try {
        return formatAccessor(property);
      } catch {
        if (property.includes(',')) return debugAccessor(property.split(','));
        return debugAccessor(property);
      }
    }
  });
}

module.exports = {
  create,
  formats: FORMATS,
  version
};
