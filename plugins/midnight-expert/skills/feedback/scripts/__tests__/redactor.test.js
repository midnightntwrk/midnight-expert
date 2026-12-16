import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const {
  redact,
  redactPII,
  redactSecrets,
  relativizePaths,
  stripCodeBlocks,
  PRESETS
} = await import(join(__dirname, '..', 'redactor.js'));
const { BIP39_ENGLISH } = await import(join(__dirname, '..', 'bip39-english.js'));

describe('redactor', () => {
  describe('redactPII', () => {
    it('redacts email addresses', () => {
      const result = redactPII('Contact john@example.com for help');
      assert.ok(!result.includes('john@example.com'));
      assert.ok(result.includes('[REDACTED-EMAIL]'));
    });

    it('redacts known git user name', () => {
      const result = redactPII('Author: Aaron Bassett committed this', {
        gitUserName: 'Aaron Bassett'
      });
      assert.ok(!result.includes('Aaron Bassett'));
      assert.ok(result.includes('[REDACTED-NAME]'));
    });

    it('redacts phone numbers', () => {
      const result = redactPII('Call +1-555-123-4567 or 555.123.4567');
      assert.ok(!result.includes('555-123-4567'));
    });

    it('redacts IP addresses', () => {
      const result = redactPII('Server at 192.168.1.100:3000');
      assert.ok(!result.includes('192.168.1.'));
      assert.ok(result.includes('[REDACTED-IP]'));
    });
  });

  describe('redactSecrets', () => {
    it('redacts OpenAI API keys', () => {
      const result = redactSecrets('Key: sk-proj-abc123def456ghi789jkl012mno345pqr678');
      assert.ok(!result.includes('sk-proj-'));
      assert.ok(result.includes('[REDACTED-SECRET]'));
    });

    it('redacts GitHub tokens', () => {
      const result = redactSecrets('Token: ghp_1234567890abcdefghijklmnopqrstuvwxyz');
      assert.ok(!result.includes('ghp_'));
      assert.ok(result.includes('[REDACTED-SECRET]'));
    });

    it('redacts Bearer tokens', () => {
      const result = redactSecrets('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc');
      assert.ok(!result.includes('eyJ'));
      assert.ok(result.includes('[REDACTED-SECRET]'));
    });

    it('redacts AWS access keys', () => {
      const result = redactSecrets('AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE');
      assert.ok(!result.includes('AKIAIOSFODNN7EXAMPLE'));
      assert.ok(result.includes('[REDACTED-SECRET]'));
    });

    it('redacts BIP-39 seed phrases (12 words)', () => {
      const seed = 'abandon ability able about above absent absorb abstract absurd abuse access accident';
      const result = redactSecrets(`My seed: ${seed}`);
      assert.ok(!result.includes('abandon ability'));
      assert.ok(result.includes('[REDACTED-SEED-PHRASE]'));
    });

    it('redacts hex private keys', () => {
      const hexKey = '0x' + 'a'.repeat(64);
      const result = redactSecrets(`Private key: ${hexKey}`);
      assert.ok(!result.includes(hexKey));
      assert.ok(result.includes('[REDACTED-PRIVATE-KEY]'));
    });

    describe('seed phrases (full BIP-39 wordlist)', () => {
      // Official BIP-39 test vector: words from across the alphabet, not just "a".
      const VECTOR = ['legal', 'winner', 'thank', 'year', 'wave', 'sausage',
        'worth', 'useful', 'legal', 'winner', 'thank', 'yellow'];

      const assertRedacted = (input) => {
        const result = redactSecrets(input);
        assert.ok(result.includes('[REDACTED-SEED-PHRASE]'), result);
        assert.ok(!/sausage/i.test(result), result);
      };

      it('loads all 2048 words', () => {
        assert.equal(BIP39_ENGLISH.length, 2048);
        assert.equal(new Set(BIP39_ENGLISH).size, 2048);
      });

      it('redacts a space-separated phrase', () => assertRedacted(VECTOR.join(' ')));
      it('redacts a capitalised phrase', () => assertRedacted('Legal ' + VECTOR.slice(1).join(' ')));
      it('redacts an upper-case phrase', () => assertRedacted(VECTOR.join(' ').toUpperCase()));
      it('redacts a comma-separated phrase', () => assertRedacted(VECTOR.join(', ')));
      it('redacts a newline-separated phrase', () => assertRedacted(VECTOR.join('\n')));
      it('redacts a JSON-escaped newline phrase', () => assertRedacted(VECTOR.join('\\n')));
      it('redacts a numbered list', () =>
        assertRedacted(VECTOR.map((w, i) => `${i + 1}. ${w}`).join('\n')));
      it('redacts a JSON array', () => assertRedacted(JSON.stringify({ mnemonic: VECTOR })));
      it('redacts a JSON array inside a raw JSONL string', () =>
        assertRedacted(JSON.stringify({ content: JSON.stringify({ mnemonic: VECTOR }) })));
      it('redacts a markdown bullet list', () => assertRedacted(VECTOR.map((w) => `* ${w}`).join('\n')));
      it('redacts a 24-word phrase', () => {
        const result = redactSecrets(`${'zoo '.repeat(23)}vote`);
        assert.equal(result, '[REDACTED-SEED-PHRASE]');
      });

      it('keeps surrounding text', () => {
        const result = redactSecrets(`Seed is ${VECTOR.join(' ')}. Done.`);
        assert.equal(result, 'Seed is [REDACTED-SEED-PHRASE]. Done.');
      });

      it('does not redact 11 wordlist words', () => {
        const text = VECTOR.slice(0, 11).join(' ');
        assert.equal(redactSecrets(text), text);
      });

      it('does not redact ordinary prose', () => {
        const text = 'The build failed because the compiler version did not match the network.';
        assert.equal(redactSecrets(text), text);
      });
    });

    describe('hex keys and seeds', () => {
      const HEX64 = 'ddf6956160d0ad420b107e364b1c3d5942dea7d0755c91ace021dedaa751f9d6';

      it('redacts 64 hex chars without a 0x prefix', () => {
        assert.equal(redactSecrets(`Seed: ${HEX64}`), 'Seed: [REDACTED-PRIVATE-KEY]');
      });

      it('redacts 64 hex chars with a 0x prefix', () => {
        assert.equal(redactSecrets(`key=0x${HEX64}`), 'key=[REDACTED-PRIVATE-KEY]');
      });

      it('redacts 128 hex chars (a BIP-39 seed)', () => {
        assert.equal(redactSecrets(HEX64 + HEX64), '[REDACTED-PRIVATE-KEY]');
      });

      it('does not redact a 40-char git SHA', () => {
        const text = 'commit 5853df4a1b2c3d4e5f60718293a4b5c6d7e8f901';
        assert.equal(redactSecrets(text), text);
      });

      it('does not redact 63 hex chars', () => {
        const text = HEX64.slice(0, 63);
        assert.equal(redactSecrets(text), text);
      });
    });

    it('redacts Midnight shielded encryption secret keys (mn_shield-esk)', () => {
      const esk = 'mn_shield-esk_preprod1qqqsdvh3q9tmyx3xdhknnxrxqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
      assert.equal(redactSecrets(`esk: ${esk} end`), 'esk: [REDACTED-SECRET] end');
    });

    describe('secrets after a JSON escape (raw session JSONL)', () => {
      const SECRETS = {
        'mn_shield-esk key': 'mn_shield-esk_preprod1qqqsdvh3q9tmyx3xdhknnxrxqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
        'hex seed': 'ddf6956160d0ad420b107e364b1c3d5942dea7d0755c91ace021dedaa751f9d6',
        'OpenAI key': 'sk-' + 'abc123def456',
        'GitHub token': 'ghp_' + 'a1B2c3D4'.repeat(4),
        'AWS key ID': 'AKIA' + 'ABCDEFGH12345678',
        'bearer token': 'Bearer ' + 'abc.def.ghi',
        'JWT': 'eyJ' + 'abc.def.ghi',
        'connection string': 'postgres://' + 'user:pass@host:5432/db',
        'KEY=value': 'API_KEY=' + 'hunter2hunter2'
      };

      for (const [name, secret] of Object.entries(SECRETS)) {
        for (const [label, sep] of [['\\n', '\n'], ['\\t', '\t']]) {
          it(`redacts a ${name} after ${label}`, () => {
            const once = JSON.stringify({ content: `value:${sep}${secret}` });
            const twice = JSON.stringify({ content: once });
            const leaked = secret.replace(/^(?:API_KEY=|Bearer )/, '');
            for (const input of [once, twice]) {
              const result = redactSecrets(input);
              assert.ok(result.includes('[REDACTED-'), result);
              assert.ok(!result.includes(leaked), result);
            }
          });
        }
      }

      it('does not redact sk- in the middle of a word', () => {
        const text = 'see task-scheduler and disk-usage-report';
        assert.equal(redactSecrets(text), text);
      });
    });

    describe('labelled contract addresses and transaction hashes', () => {
      const HEX64 = 'ddf6956160d0ad420b107e364b1c3d5942dea7d0755c91ace021dedaa751f9d6';
      const json = JSON.stringify({ contractAddress: HEX64, txHash: HEX64 });

      for (const text of [
        `Contract address: ${HEX64}`,
        `**Contract address:** \`${HEX64}\``,
        `contract_address=${HEX64}`,
        `txHash=0x${HEX64}`,
        `tx id ${HEX64}`,
        `Transaction hash: ${HEX64}`,
        json,
        JSON.stringify({ content: json }),
        JSON.stringify({ content: `deployed\ntxId: ${HEX64}` })
      ]) {
        it(`keeps ${text.replaceAll(HEX64, '<hex>')}`, () => assert.equal(redactSecrets(text), text));
      }

      for (const text of [
        `seed: ${HEX64}`,
        `address: ${HEX64}`,
        `hash: ${HEX64}`,
        `contract address seed: ${HEX64}`,
        `contract address:\n${HEX64}`,
        JSON.stringify({ content: `contract address:\n${HEX64}` }),
        `contract address: ${HEX64}${HEX64}`,
        `contract address: ${HEX64} ${HEX64.replace('d', 'e')}`
      ]) {
        it(`redacts ${JSON.stringify(text.replaceAll(HEX64, '<hex>'))}`, () => {
          assert.ok(redactSecrets(text).includes('[REDACTED-PRIVATE-KEY]'));
        });
      }
    });

    it('redacts .env style values', () => {
      const result = redactSecrets('DATABASE_URL=postgres://user:pass@host:5432/db');
      assert.ok(!result.includes('postgres://'));
      assert.ok(result.includes('[REDACTED-SECRET]'));
    });
  });

  describe('relativizePaths', () => {
    it('replaces project root with ./', () => {
      const result = relativizePaths(
        'File at /Users/testuser/Projects/myproject/src/foo.js',
        { homeDir: '/Users/testuser', projectRoot: '/Users/testuser/Projects/myproject' }
      );
      assert.ok(result.includes('./src/foo.js'));
    });

    it('replaces non-project home paths with ~/', () => {
      const result = relativizePaths(
        'Config at /Users/testuser/.config/settings.json',
        { homeDir: '/Users/testuser', projectRoot: '/Users/testuser/Projects/myproject' }
      );
      assert.ok(result.includes('~/.config/settings.json'));
    });
  });

  describe('stripCodeBlocks', () => {
    it('replaces fenced code blocks', () => {
      const input = 'Here is code:\n```js\nconst x = 1;\nconsole.log(x);\n```\nAnd more text.';
      const result = stripCodeBlocks(input);
      assert.ok(!result.includes('const x = 1'));
      assert.ok(result.includes('[code block removed]'));
      assert.ok(result.includes('And more text'));
    });
  });

  describe('PRESETS', () => {
    it('defines all five preset tiers', () => {
      assert.ok(PRESETS.none);
      assert.ok(PRESETS.light);
      assert.ok(PRESETS.medium);
      assert.ok(PRESETS.heavy);
      assert.ok(PRESETS['conversation-only']);
    });

    it('none preset disables all transforms', () => {
      const p = PRESETS.none;
      assert.equal(p.pii, false);
      assert.equal(p.secrets, false);
      assert.equal(p.paths, false);
      assert.equal(p.hookNoise, false);
      assert.equal(p.toolInputs, 'keep');
      assert.equal(p.toolOutputs, 'keep');
      assert.equal(p.codeBlocks, false);
    });

    it('conversation-only strips everything', () => {
      const p = PRESETS['conversation-only'];
      assert.equal(p.pii, true);
      assert.equal(p.secrets, true);
      assert.equal(p.paths, 'strip');
      assert.equal(p.hookNoise, true);
      assert.equal(p.toolInputs, 'strip');
      assert.equal(p.toolOutputs, 'strip');
      assert.equal(p.codeBlocks, true);
    });
  });

  describe('redact (full pipeline)', () => {
    it('applies medium preset to an IR object', () => {
      const ir = {
        metadata: { sessionId: 's1', project: '/Users/testuser/Projects/myproject' },
        sections: [{
          index: 0, included: true,
          messages: [
            {
              id: 'u1', type: 'user',
              content: 'Fix /Users/testuser/Projects/myproject/src/auth.js and email me at john@example.com',
              timestamp: '2026-01-01T00:00:00Z'
            },
            {
              id: 'a1', type: 'assistant',
              textContent: 'I see the file at /Users/testuser/Projects/myproject/src/auth.js',
              toolCalls: [{
                id: 't1', name: 'Read',
                input: { file_path: '/Users/testuser/Projects/myproject/src/auth.js' },
                result: 'const secret = "sk-proj-abc123";'
              }],
              timestamp: '2026-01-01T00:01:00Z'
            }
          ]
        }],
        subagents: []
      };

      const result = redact(ir, {
        preset: 'medium',
        homeDir: '/Users/testuser',
        projectRoot: '/Users/testuser/Projects/myproject'
      });

      // PII redacted
      assert.ok(!result.sections[0].messages[0].content.includes('john@example.com'));
      // Secrets redacted
      assert.ok(!result.sections[0].messages[1].toolCalls[0].result.includes('sk-proj-'));
      // Paths relativized
      assert.ok(result.sections[0].messages[1].textContent.includes('./src/auth.js'));
      // Original IR not mutated
      assert.ok(ir.sections[0].messages[0].content.includes('john@example.com'));
    });
  });
});
