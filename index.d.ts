type AESFormat =
  | 'unicode-braced'
  | 'surrogate'
  | 'python'
  | 'c-universal'
  | 'hex-braced'
  | 'html'
  | 'html-decimal'
  | 'css'
  | 'url'
  | 'utf8-hex'
  | 'codepoint'
  | 'base64'
  | 'literal'
  | 'octal'
  | 'binary'
  | 'hex-spaced'
  | 'sql-unicode'
  | 'powershell'
  | 'haskell';

type AESFormatAlias = AESFormat | 'UTF' | 'UTF-8' | 'UTF8' | 'UTF-16' | 'UTF16' | 'UTF-32' | 'UTF32' | 'ALL' | 'all' | '*';
type AESAllowedFormats = AESFormatAlias | AESFormatAlias[] | Set<AESFormatAlias> | null;
type AESFileStatus = 'changed' | 'would-change' | 'unchanged' | 'skipped' | 'error';
type AESDebugValue = string | AESDebugValue[];
type AESDebugOutput = string | AESDebugOutput[];
type AESLogger = (value: unknown) => void;
type AESRetry = boolean | number | { attempts: number; maxAttempts?: number };

interface AESMojibakeCandidate {
  start: number;
  end: number;
  text: string;
}

interface AESAmbiguousToken {
  token?: string;
  text?: string;
  recoverable: false;
  reason: string;
  candidates?: string[];
  start?: number;
}

interface AESRepairReport {
  repaired: number;
  attempts: number;
  ambiguous: AESAmbiguousToken[];
}

interface AESFileResult {
  file: string;
  status: AESFileStatus;
  format?: AESFormat | 'auto-detect' | null;
  formatSource?: string;
  bytes?: number;
  bytesBefore?: number;
  bytesAfter?: number;
  emojisBefore?: number;
  emojisAfter?: number;
  placeholders?: number;
  backup?: string;
  reason?: string;
  error?: string;
  repair?: AESRepairReport;
}

interface AESResult {
  action: 'encode' | 'decode' | 'repair';
  format: AESFormat;
  allowed: AESFormat[] | null;
  dryRun: boolean;
  requested: string[];
  files: AESFileResult[];
  summary: {
    total: number;
    changed: number;
    unchanged: number;
    skipped: number;
    errors: number;
    placeholders: number;
    mojibakeRepaired: number;
    unresolvedMojibake: number;
  };
}

interface AESOptions {
  files?: string | string[];
  format?: AESFormatAlias | string;
  encoding?: AESFormatAlias | string;
  decodeFormat?: AESFormatAlias | string;
  /** Format allow-list; 'all' (case-insensitive) enables every decoder format. */
  allowed?: AESAllowedFormats | string;
  args?: string | string[];
  cwd?: string;
  dryRun?: boolean;
  write?: boolean;
  backup?: boolean;
  strict?: boolean;
  maxFileSize?: number;
  maxFiles?: number;
  excludeDirs?: string | string[];
  log?: boolean;
  logger?: AESLogger;
  extension?: string;
  excludedRanges?: Array<{ start: number; end: number }>;
  retry?: AESRetry;
  repairMap?: Record<string, string>;
  maxRepairAttempts?: number;
}

interface AESConfig extends AESOptions {
  files?: string | string[];
  fileFormats?: Record<string, AESFormatAlias | string>;
}

interface AESDebugAccessor {
  encode(options?: AESOptions): AESDebugOutput;
  decode(options?: AESOptions): AESDebugOutput;
  repair(options?: AESOptions): AESDebugOutput;
  readonly value: Readonly<AESDebugValue>;
}

interface AESFormatAccessor {
  encode(options?: AESOptions): AESResult;
  decode(options?: AESOptions): AESResult;
  repair(options?: AESOptions): AESResult;
  readonly format: AESFormat;
}

interface AESFormatInfo {
  name: AESFormat;
  aliases: readonly string[];
  description: string;
  example: string;
  languages: readonly string[];
  capabilities: readonly ('encode' | 'decode' | 'repair' | 'array')[];
}

interface AESCatalog {
  package: '@xof/aes';
  version: string;
  actions: Readonly<Record<'encode' | 'decode' | 'repair' | 'array' | 'inspect', string>>;
  formats: readonly AESFormatInfo[];
}

interface AESInspectResult {
  value: string;
  emojis: string[];
  placeholders: number;
  decoded: string;
  mojibake: {
    candidates: AESMojibakeCandidate[];
    ambiguous: AESAmbiguousToken[];
    canRetry: boolean;
  };
}

interface AESInstance {
  all(options?: { log?: boolean; logger?: AESLogger }): AESCatalog;
  encode(options?: AESOptions): AESResult;
  decode(options?: AESOptions): AESResult;
  repair(options?: AESOptions): AESResult;
  encodeText(value: string, options?: AESOptions): string;
  decodeText(value: string, options?: AESOptions): string;
  repairText(value: string, options?: AESOptions): string;
  debug(value: AESDebugValue): AESDebugAccessor;
  array(values: AESDebugValue[]): AESDebugAccessor;
  inspect(value: string): AESInspectResult;
  getConfig(): Readonly<AESConfig>;
  readonly formats: Readonly<Record<AESFormat, string>>;
  readonly version: string;
  [key: string]: any;
}

declare function create(config?: AESConfig): AESInstance;

declare namespace create {
  const create: (config?: AESConfig) => AESInstance;
  const formats: Readonly<Record<AESFormat, string>>;
  const version: string;
}

export = create;
