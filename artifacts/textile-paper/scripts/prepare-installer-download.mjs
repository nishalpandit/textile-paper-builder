// Run only for a completed release. Never print signed storage URLs.
import { createRequire } from 'node:module';
import { createReadStream } from 'node:fs';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild');
const output = path.resolve(root, '../../generated-artifacts/windows-online');
const manifest = (await readFile(path.join(output, 'SHA256SUMS.txt'), 'utf8')).trim();
const [hash, filename] = manifest.split(/\s+/);
if (!/^[a-f0-9]{64}$/.test(hash) || !/^Textile-Paper-Builder-Online-Setup-\d+\.\d+\.\d+-x64\.exe$/.test(filename)) {
  throw new Error('Invalid installer manifest.');
}
const installer = path.join(output, filename);
const size = (await stat(installer)).size;
const localHash = createHash('sha256');
for await (const chunk of createReadStream(installer)) localHash.update(chunk);
if (localHash.digest('hex') !== hash) throw new Error('Installer checksum mismatch.');
const helper = path.join(output, 'storage-client.cjs');
const apiRequire = createRequire(path.resolve(root, '../api-server/package.json'));
const storagePackage = apiRequire.resolve('@google-cloud/storage');
await build({
  entryPoints: [path.resolve(root, '../api-server/src/lib/objectStorage.ts')],
  outfile: helper, bundle: true, packages: 'external', platform: 'node', format: 'cjs',
  plugins: [{
    name: 'resolve-api-storage-client',
    setup(builder) {
      builder.onResolve({ filter: /^@google-cloud\/storage$/ }, () => ({ path: storagePackage, external: true }));
    },
  }],
});
const { ObjectStorageService } = require(helper);
const storage = new ObjectStorageService();
const putUrl = await storage.getObjectEntityUploadURL();
const upload = await fetch(putUrl, {
  method: 'PUT', body: Readable.toWeb(createReadStream(installer)), duplex: 'half',
  headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
  signal: AbortSignal.timeout(300000),
});
if (!upload.ok) throw new Error(`Storage upload failed: ${upload.status}`);
const file = await storage.getObjectEntityFile(storage.normalizeObjectEntityPath(putUrl));
await file.setMetadata({
  contentType: 'application/octet-stream',
  contentDisposition: `attachment; filename="${filename}"`,
});
const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
const sign = await fetch('http://127.0.0.1:1106/object-storage/signed-object-url', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ bucket_name: file.bucket.name, object_name: file.name, method: 'GET', expires_at: expiresAt }),
  signal: AbortSignal.timeout(30000),
});
if (!sign.ok) throw new Error(`Storage download signing failed: ${sign.status}`);
const { signed_url: downloadUrl } = await sign.json();
// Validate the delivered bytes, not merely the HTTP status or filename.
const downloaded = await fetch(downloadUrl, { signal: AbortSignal.timeout(300000) });
if (!downloaded.ok || !downloaded.body) throw new Error('Download verification failed.');
let count = 0;
const remoteHash = createHash('sha256');
for await (const chunk of downloaded.body) { count += chunk.length; remoteHash.update(chunk); }
if (count !== size || remoteHash.digest('hex') !== hash) throw new Error('Downloaded installer checksum mismatch.');
const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
await writeFile(path.join(output, 'download-verified.html'), `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Textile Paper Builder — verified setup download</title>
<style>body{font:17px/1.6 system-ui;background:#f3f5fa;color:#172544;max-width:720px;margin:7vh auto;padding:24px}main{background:white;padding:32px;border-radius:16px}a{display:inline-block;background:#343cce;color:white;padding:14px 22px;border-radius:8px;text-decoration:none}code{overflow-wrap:anywhere;font-size:12px}</style>
<main><h1>Textile Paper Builder Online</h1><h2>Windows 10/11 · 64-bit</h2>
<p>Version ${filename.match(/Setup-(.*)-x64/)[1]} · ${(size / 1000000).toFixed(1)} MB</p>
<a href="${escape(downloadUrl)}">Download Windows setup (.exe)</a>
<p>This verified download expires on ${escape(expiresAt)} (UTC). After that, request a fresh download.</p>
<p>This is the online edition. It is not a verified offline-first release. Reinstalling does not recover or upload unsynced papers.</p>
<p>Close the running Online app before installing. Keep your older offline app and its data. This installer is unsigned; do not disable antivirus.</p>
<p>Package checks passed on Linux. Installation on physical Windows and two-PC designer/admin sync remain unverified.</p>
<p>SHA-256:<br><code>${hash}</code></p></main></html>`);
console.log(JSON.stringify({ filename, bytes: size, checksumVerified: true, expiresAt, page: 'generated-artifacts/windows-online/download-verified.html' }));
