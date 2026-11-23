import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { build } = require('esbuild');
const folder = mkdtempSync(path.join(tmpdir(), 'textile-proof-'));
try {
  const outfile = path.join(folder, 'proof.cjs');
  await build({
    entryPoints: [fileURLToPath(new URL('../src/lib/desktop-proof.ts', import.meta.url))],
    outfile, bundle: true, platform: 'node', format: 'cjs',
  });
  // An ephemeral in-memory fixture key, never a workspace secret.
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
  const proof = require(outfile);
  const verifier = randomBytes(32).toString('base64url');
  const challenge = proof.desktopChallenge(verifier);
  const token = proof.signDesktopProof({
    purpose: 'desktop-grant', userId: 'test-user', sessionId: 'test-session',
    exp: Date.now() + 90_000, challenge,
  });
  assert.equal(proof.readDesktopProof(token, 'desktop-grant').challenge, challenge);
  assert.equal(proof.readDesktopProof(token, 'desktop-session'), null);
  const parts = token.split('.');
  const changed = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  changed.userId = 'different-user';
  assert.equal(proof.readDesktopProof(`${Buffer.from(JSON.stringify(changed)).toString('base64url')}.${parts[1]}`, 'desktop-grant'), null);
  const expired = proof.signDesktopProof({ purpose: 'desktop-grant', userId: 'a', sessionId: 'b', exp: Date.now() - 1 });
  assert.equal(proof.readDesktopProof(expired, 'desktop-grant'), null);
  assert.equal(proof.readDesktopProof('invalid', 'desktop-grant'), null);
  assert.notEqual(proof.desktopChallenge(randomBytes(32).toString('base64url')), challenge);
  delete process.env.SESSION_SECRET;
  assert.throws(() => proof.signDesktopProof({ purpose: 'desktop-grant', userId: 'a', sessionId: 'b', exp: Date.now() + 1 }), /not configured/);
  console.log('PASS: signed desktop grants, purpose separation, expiry, tamper rejection, PKCE challenge binding and explicit missing-key failure.');
} finally { rmSync(folder, { recursive: true, force: true }); }
