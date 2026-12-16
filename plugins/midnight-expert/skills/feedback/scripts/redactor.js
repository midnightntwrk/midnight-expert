/**
 * redactor.js — PII, secrets, path, and structural redaction for transcript IR.
 *
 * Security note: false positives (over-redaction) are acceptable;
 * false negatives (missed secrets) are not.
 */

import { BIP39_ENGLISH } from './bip39-english.js';

// ── Seed-phrase detection ─────────────────────────────────────────────────────

const BIP39_WORDS = new Set(BIP39_ENGLISH);

// BIP-39 mnemonics are 12–24 words. Shorter runs are not redacted.
const MIN_SEED_WORDS = 12;

// Words, plus \n \r \t escape sequences (as they appear in JSON-encoded transcripts),
// which are matched so they act as separators rather than gluing onto the next word.
const SEED_TOKEN = /\\[nrt]|[A-Za-z]+/g;

// What may sit between two words of one phrase: anything that isn't a letter (whitespace,
// punctuation, quotes, list markers, JSON escapes like \" and \\n), or an escaped \n \r \t.
const SEED_SEPARATOR = /^(?:[^A-Za-z]|\\[nrt])+$/;

/**
 * Replace every run of MIN_SEED_WORDS or more BIP-39 words (case-insensitive,
 * separated as SEED_SEPARATOR allows) with [REDACTED-SEED-PHRASE].
 *
 * @param {string} text
 * @returns {string}
 */
function redactSeedPhrases(text) {
  const spans = [];
  let runStart = -1;
  let runEnd = -1;
  let runLength = 0;

  const closeRun = () => {
    if (runLength >= MIN_SEED_WORDS) spans.push([runStart, runEnd]);
    runStart = -1;
    runEnd = -1;
    runLength = 0;
  };

  for (const match of text.matchAll(SEED_TOKEN)) {
    const token = match[0];
    if (token.startsWith('\\')) continue; // escape sequence: part of a separator
    const start = match.index;
    const end = start + token.length;

    if (!BIP39_WORDS.has(token.toLowerCase())) {
      closeRun();
      continue;
    }
    if (runLength > 0 && !SEED_SEPARATOR.test(text.slice(runEnd, start))) {
      closeRun();
    }
    if (runLength === 0) runStart = start;
    runEnd = end;
    runLength++;
  }
  closeRun();

  let out = text;
  for (let i = spans.length - 1; i >= 0; i--) {
    const [start, end] = spans[i];
    out = out.slice(0, start) + '[REDACTED-SEED-PHRASE]' + out.slice(end);
  }
  return out;
}

// ── Secret boundaries and hex labels ──────────────────────────────────────────

// Where a secret may start: a word boundary, or right after a JSON escape. In a raw
// session log a secret on its own line reads "\nsk-...", and \b sees no boundary there.
// The rules below repeat this as a literal prefix, so that every pattern stays a constant:
//   (?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))

// 64+ hex characters, with an optional 0x prefix and an optional label in front of it.
// The label must sit directly before the value, on the same line.
const LABELLED_HEX =
  /((?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))(?:contract[ _-]?address|(?:tx|transaction)[ _-]?(?:hash|id))[ \t"'`*:=\\]{1,12})?(?<![0-9a-f])(?:0x)?([0-9a-f]{64,})(?![0-9a-f])/gi;

// ── Individual transform functions ────────────────────────────────────────────

/**
 * Redact PII: emails, phone numbers, IP addresses, git user name/email.
 *
 * @param {string} text
 * @param {object} [options]
 * @param {string} [options.gitUserName]
 * @param {string} [options.gitUserEmail]
 * @returns {string}
 */
export function redactPII(text, options = {}) {
  if (typeof text !== 'string') return text;
  let out = text;

  // Git user name (exact match, case-sensitive)
  if (options.gitUserName && options.gitUserName.trim()) {
    const escaped = options.gitUserName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'g'), '[REDACTED-NAME]');
  }

  // Git user email (exact match, before general email regex to avoid double-hit)
  if (options.gitUserEmail && options.gitUserEmail.trim()) {
    const escaped = options.gitUserEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), '[REDACTED-EMAIL]');
  }

  // Email addresses
  out = out.replace(/\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g, '[REDACTED-EMAIL]');

  // IP addresses (IPv4) — before phone numbers to avoid partial overlap
  out = out.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[REDACTED-IP]');

  // Phone numbers — various formats
  // +1-555-123-4567 | 555.123.4567 | (555) 123-4567 | 555-123-4567
  out = out.replace(
    /(?:\+\d{1,3}[\s\-]?)?(?:\(?\d{3}\)?[\s.\-])\d{3}[\s.\-]\d{4}\b/g,
    '[REDACTED-PHONE]'
  );

  return out;
}

/**
 * Redact secrets: API keys, tokens, seed phrases, private keys, env values.
 *
 * @param {string} text
 * @returns {string}
 */
export function redactSecrets(text) {
  if (typeof text !== 'string') return text;
  let out = text;

  // Hex keys and seeds: 64+ hex characters, with or without a 0x prefix.
  // A 64-char value labelled as a contract address or a transaction hash/ID is kept, since
  // it's often the main clue in a bug report. Unlabelled ones, and SHA-256 digests, can't be
  // told apart from a seed and are redacted; over-redaction is acceptable.
  // Git commit SHAs (40 chars) are unaffected.
  out = out.replace(LABELLED_HEX, (match, label = '', hex) =>
    label && hex.length === 64 ? match : `${label}[REDACTED-PRIVATE-KEY]`
  );

  // Midnight shielded encryption secret keys: Bech32m, mn_shield-esk[_<network>]1<data>
  // (see ShieldedEncryptionSecretKey in midnight-wallet packages/address-format).
  out = out.replace(/mn_shield-esk[a-z0-9_-]*1[02-9ac-hj-np-z]{6,}/gi, '[REDACTED-SECRET]');

  // BIP-39 seed phrases: 12+ consecutive wordlist words
  out = redactSeedPhrases(out);

  // OpenAI API keys: sk- followed by alphanumeric and hyphens (6+ chars)
  // Real keys are much longer but we match shorter test fixtures too
  out = out.replace(/(?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))sk-[A-Za-z0-9\-_]{6,}/g, '[REDACTED-SECRET]');

  // GitHub tokens: ghp_, ghs_, gho_, ghu_, ghr_ prefixed tokens
  out = out.replace(/(?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))gh[pshour]_[A-Za-z0-9]{20,}/g, '[REDACTED-SECRET]');

  // AWS access key IDs: AKIA followed by 16 uppercase alphanumeric
  out = out.replace(/(?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))AKIA[A-Z0-9]{16}\b/g, '[REDACTED-SECRET]');

  // Bearer tokens (JWT-style: three base64url segments separated by dots)
  out = out.replace(/(?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_.]+/g, 'Bearer [REDACTED-SECRET]');

  // Generic JWT tokens not preceded by "Bearer " (eyJ header)
  out = out.replace(/(?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_.]+/g, '[REDACTED-SECRET]');

  // Connection strings / URLs with credentials: proto://user:pass@host
  out = out.replace(/(?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))(?:postgres|postgresql|mysql|mongodb|redis|amqp|ftp|sftp|smtp):\/\/[^\s"'`<>]*/gi, '[REDACTED-SECRET]');

  // .env-style assignments: KEY=value (value is non-trivially sensitive)
  // Match patterns like DATABASE_URL=..., SECRET_KEY=..., PASSWORD=..., TOKEN=..., etc.
  out = out.replace(
    /(?:(?<![A-Za-z0-9_])|(?<=\\[nrtbf]))(DATABASE_URL|SECRET(?:_KEY)?|PASSWORD|PASSWD|TOKEN|API_KEY|PRIVATE_KEY|ACCESS_KEY|AUTH_(?:TOKEN|SECRET)|ENCRYPTION_KEY|SIGNING_KEY|WEBHOOK_SECRET|JWT_SECRET|OAUTH_(?:TOKEN|SECRET)|AWS_SECRET_ACCESS_KEY|AWS_ACCESS_KEY_ID)=\S+/gi,
    (_, key) => `${key}=[REDACTED-SECRET]`
  );

  return out;
}

/**
 * Replace absolute paths under projectRoot with ./ and homeDir with ~/
 *
 * @param {string} text
 * @param {object} options
 * @param {string} options.homeDir
 * @param {string} options.projectRoot
 * @returns {string}
 */
export function relativizePaths(text, options = {}) {
  if (typeof text !== 'string') return text;
  const { homeDir, projectRoot } = options;
  let out = text;

  // Project root first (more specific)
  if (projectRoot) {
    const escaped = projectRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped + '(/|$)', 'g'), (_, sep) => './' + (sep === '/' ? '' : ''));
    // Handle trailing slash edge case — ensure paths like ./src/foo.js not .//src/foo.js
    out = out.replace(/\.\/\//g, './');
  }

  // Then home dir (less specific)
  if (homeDir) {
    const escaped = homeDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped + '(/|$)', 'g'), (_, sep) => '~/' + (sep === '/' ? '' : ''));
    out = out.replace(/~\/\//g, '~/');
  }

  return out;
}

/**
 * Strip fenced code blocks (``` ... ```), replacing with [code block removed].
 *
 * @param {string} text
 * @returns {string}
 */
export function stripCodeBlocks(text) {
  if (typeof text !== 'string') return text;
  // Match fenced code blocks with optional language tag
  return text.replace(/```[^\n]*\n[\s\S]*?```/g, '[code block removed]');
}

// ── PRESETS ───────────────────────────────────────────────────────────────────

export const PRESETS = {
  none: {
    pii: false,
    secrets: false,
    paths: false,
    hookNoise: false,
    toolInputs: 'keep',
    toolOutputs: 'keep',
    codeBlocks: false,
  },
  light: {
    pii: true,
    secrets: true,
    paths: false,
    hookNoise: false,
    toolInputs: 'keep',
    toolOutputs: 'keep',
    codeBlocks: false,
  },
  medium: {
    pii: true,
    secrets: true,
    paths: 'relativize',
    hookNoise: true,
    toolInputs: 'keep',
    toolOutputs: 'keep',
    codeBlocks: false,
  },
  heavy: {
    pii: true,
    secrets: true,
    paths: 'relativize',
    hookNoise: true,
    toolInputs: 'names-only',
    toolOutputs: 'summary-only',
    codeBlocks: true,
  },
  'conversation-only': {
    pii: true,
    secrets: true,
    paths: 'strip',
    hookNoise: true,
    toolInputs: 'strip',
    toolOutputs: 'strip',
    codeBlocks: true,
  },
};

// ── String transform pipeline ─────────────────────────────────────────────────

/**
 * Apply string-level transforms to a single text value.
 */
function applyStringTransforms(text, config, piiOptions) {
  if (typeof text !== 'string') return text;
  let out = text;

  if (config.pii) {
    out = redactPII(out, piiOptions);
  }
  if (config.secrets) {
    out = redactSecrets(out);
  }
  if (config.paths === 'relativize') {
    out = relativizePaths(out, piiOptions);
  } else if (config.paths === 'strip') {
    // Strip absolute paths entirely
    if (piiOptions.projectRoot) {
      const escaped = piiOptions.projectRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(escaped + '[^\\s"\'`]*', 'g'), '[PATH-REMOVED]');
    }
    if (piiOptions.homeDir) {
      const escaped = piiOptions.homeDir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(escaped + '[^\\s"\'`]*', 'g'), '[PATH-REMOVED]');
    }
  }
  if (config.codeBlocks) {
    out = stripCodeBlocks(out);
  }

  return out;
}

// ── Main redact pipeline ──────────────────────────────────────────────────────

/**
 * Deep-clone an IR object and apply redaction according to preset + overrides.
 *
 * @param {object} ir - The IR object from the parser
 * @param {object} options
 * @param {string} [options.preset='none'] - Preset name
 * @param {object} [options.overrides={}] - Field overrides on top of preset
 * @param {string} [options.homeDir] - User's home directory path
 * @param {string} [options.projectRoot] - Project root path
 * @param {string} [options.gitUserName] - Git user name for PII redaction
 * @param {string} [options.gitUserEmail] - Git user email for PII redaction
 * @returns {object} Redacted IR (deep clone, original not mutated)
 */
export function redact(ir, options = {}) {
  const {
    preset = 'none',
    overrides = {},
    homeDir = '',
    projectRoot = '',
    gitUserName = '',
    gitUserEmail = '',
  } = options;

  // Resolve config
  const base = PRESETS[preset] ?? PRESETS.none;
  const config = { ...base, ...overrides };

  // PII options passed to string transforms
  const piiOptions = { homeDir, projectRoot, gitUserName, gitUserEmail };

  // Deep clone
  const cloned = JSON.parse(JSON.stringify(ir));

  // Walk sections → messages
  if (Array.isArray(cloned.sections)) {
    for (const section of cloned.sections) {
      if (!Array.isArray(section.messages)) continue;

      for (const msg of section.messages) {
        // User messages: redact content (string)
        if (msg.type === 'user' && typeof msg.content === 'string') {
          msg.content = applyStringTransforms(msg.content, config, piiOptions);
        }

        // Assistant messages
        if (msg.type === 'assistant') {
          // textContent field (manually constructed IRs)
          if (typeof msg.textContent === 'string') {
            msg.textContent = applyStringTransforms(msg.textContent, config, piiOptions);
          }
          // content field (parser-produced IRs)
          if (typeof msg.content === 'string') {
            msg.content = applyStringTransforms(msg.content, config, piiOptions);
          }

          // Tool calls
          if (Array.isArray(msg.toolCalls)) {
            if (config.toolInputs === 'strip') {
              msg.toolCalls = undefined;
            } else {
              for (const call of msg.toolCalls) {
                // Tool input
                if (config.toolInputs === 'names-only') {
                  call.input = null;
                } else if (config.toolInputs === 'keep' && call.input && typeof call.input === 'object') {
                  // Redact string values within input object
                  for (const [k, v] of Object.entries(call.input)) {
                    if (typeof v === 'string') {
                      call.input[k] = applyStringTransforms(v, config, piiOptions);
                    }
                  }
                }

                // Tool output / result
                if (config.toolOutputs === 'strip') {
                  call.result = null;
                } else if (config.toolOutputs === 'summary-only') {
                  call.result = '[Tool output — summary needed]';
                } else if (config.toolOutputs === 'keep' && typeof call.result === 'string') {
                  call.result = applyStringTransforms(call.result, config, piiOptions);
                }
              }
            }
          }
        }
      }
    }
  }

  return cloned;
}

// ── CLI entrypoint ────────────────────────────────────────────────────────────

if (process.argv[1] && process.argv[1].endsWith('redactor.js')) {
  const args = process.argv.slice(2);
  const getFlag = (name) => {
    const idx = args.indexOf(name);
    return idx !== -1 ? args[idx + 1] : undefined;
  };

  const preset = getFlag('--preset') ?? 'none';
  const homeDir = getFlag('--home-dir') ?? '';
  const projectRoot = getFlag('--project-root') ?? '';
  const gitUserName = getFlag('--git-user-name') ?? '';
  const gitUserEmail = getFlag('--git-user-email') ?? '';

  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => { raw += chunk; });
  process.stdin.on('end', () => {
    const ir = JSON.parse(raw);
    const result = redact(ir, { preset, homeDir, projectRoot, gitUserName, gitUserEmail });
    process.stdout.write(JSON.stringify(result));
  });
}
