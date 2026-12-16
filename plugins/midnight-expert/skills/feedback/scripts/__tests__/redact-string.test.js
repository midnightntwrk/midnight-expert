import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(__dirname, '..', 'redact-string.js');

function run(input, env = {}) {
  return spawnSync('node', [SCRIPT], {
    input,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

describe('redact-string.js', () => {
  it('redacts an AKIA-shaped AWS access key', () => {
    const result = run('My access key is AKIA1234567890ABCDEF in the config.');
    assert.equal(result.status, 0, result.stderr);
    assert.ok(!result.stdout.includes('AKIA1234567890ABCDEF'));
    assert.ok(result.stdout.includes('[REDACTED-SECRET]'));
  });

  it('redacts a BIP-39 mnemonic outside the a-words', () => {
    const phrase = 'legal winner thank year wave sausage worth useful legal winner thank yellow';
    const result = run(`${phrase}\n`);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '[REDACTED-SEED-PHRASE]\n');
  });

  it('redacts a 64-char hex seed without a 0x prefix', () => {
    const result = run('Seed: ddf6956160d0ad420b107e364b1c3d5942dea7d0755c91ace021dedaa751f9d6\n');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, 'Seed: [REDACTED-PRIVATE-KEY]\n');
  });

  it('keeps a labelled contract address and redacts the seed next to it', () => {
    const hex = 'ddf6956160d0ad420b107e364b1c3d5942dea7d0755c91ace021dedaa751f9d6';
    const result = run(`Contract address: ${hex}\nSeed: ${hex}\n`);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `Contract address: ${hex}\nSeed: [REDACTED-PRIVATE-KEY]\n`);
  });

  it('redacts an email address', () => {
    const result = run('Contact alice@example.com for help');
    assert.equal(result.status, 0);
    assert.ok(!result.stdout.includes('alice@example.com'));
    assert.ok(result.stdout.includes('[REDACTED-EMAIL]'));
  });

  it('does not perform shell expansion on stdin content', () => {
    // Critical: $HOME inside the input must NOT be expanded to /Users/<name>
    const input = 'Path: $HOME/secret/.env';
    const result = run(input, { HOME: '/Users/test' });
    assert.equal(result.status, 0);
    // The literal $HOME should still appear (or be redacted) but never expanded
    assert.ok(!result.stdout.includes('/Users/test/secret/.env'));
  });

  it('relativizes paths under project root', () => {
    const result = run('/repo/src/foo.js was changed', {
      PROJECT_ROOT: '/repo',
    });
    assert.equal(result.status, 0);
    assert.ok(result.stdout.includes('./src/foo.js'));
  });
});
