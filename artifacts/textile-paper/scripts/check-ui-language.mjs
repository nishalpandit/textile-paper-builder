import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const artifacts = fileURLToPath(new URL('../../', import.meta.url));
const app = path.join(artifacts, 'textile-paper');
const sourceFiles = ['src', 'electron', 'public'].flatMap(dir =>
  readdirSync(path.join(app, dir), { recursive: true }).map(file => path.join(app, dir, file)),
);
sourceFiles.push(path.join(app, 'index.html'), ...readdirSync(path.join(artifacts, 'api-server/src'), { recursive: true })
  .map(file => path.join(artifacts, 'api-server/src', file)));

// Guard app-owned text only. Names, filenames, and other user data may use any script.
const remaining = sourceFiles
  .filter(file => /\.(?:[cm]?[jt]sx?|html|css|svg)$/.test(file))
  .filter(file => /\p{Script=Devanagari}|lang=["']hi(?:-|["'])|\bkarein\b|\bapna\b/iu.test(readFileSync(file, 'utf8')))
  .map(file => path.relative(artifacts, file));
assert.deepEqual(remaining, [], 'App-owned interface copy and API messages should be in English.');
console.log('PASS: no untranslated Hindi or Hinglish found in app-owned UI and API text.');
