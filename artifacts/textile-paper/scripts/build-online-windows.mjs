import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync, symlinkSync, lstatSync, unlinkSync, existsSync } from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(root, '../../generated-artifacts/windows-online');
const staging = path.join(output, 'app');
const sourcePackage = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = '1.1.2';
// Obtain the value from verified deployment metadata and configure it through
// project settings. Never ship a development preview or invent a live address.
const url = new URL(process.env.DESKTOP_ACCOUNT_URL || '');
if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
    || url.pathname !== '/' || url.hostname.endsWith('.replit.dev')
    || ['localhost', '127.0.0.1'].includes(url.hostname)) {
  throw new Error('DESKTOP_ACCOUNT_URL must be the verified published HTTPS origin.');
}
for (const route of ['/api/healthz', '/sign-in']) {
  const response = await fetch(`${url.origin}${route}`, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Published service is not ready (${route}: ${response.status}).`);
  if (route === '/api/healthz' && (await response.json()).status !== 'ok') throw new Error('Published API health check failed.');
}
mkdirSync(staging, { recursive: true });
copyFileSync(path.join(root, 'electron/online-main.cjs'), path.join(staging, 'online-main.cjs'));
writeFileSync(path.join(staging, 'online-config.json'), JSON.stringify({ accountUrl: url.origin }));
writeFileSync(path.join(staging, 'online-offline.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Connection needed — Textile Paper Builder</title>
<style>body{font:18px/1.6 system-ui;color:#20345a;background:#f4f6f8;max-width:640px;margin:12vh auto;padding:32px}a{display:inline-block;background:#245bce;color:white;padding:12px 24px;border-radius:8px;text-decoration:none}</style>
</head><body><h1>Connect to the internet</h1><p>This online edition could not reach your published workspace.</p>
<p>Check your internet connection and try again. No local workspace data was deleted.</p>
<a href="${url.origin}/sign-in">Try again</a><p>Your older offline installation and its data remain separate.</p></body></html>`);
writeFileSync(path.join(staging, 'package.json'), JSON.stringify({
  name: 'textile-paper-builder-online', version,
  description: 'Textile Paper Builder online workspaces for Windows 10 and 11',
  author: 'Textile Paper Builder', main: 'online-main.cjs',
}));
const config = path.join(output, 'builder.json');
writeFileSync(config, JSON.stringify({
  appId: 'com.textilepaper.builder.online', productName: 'Textile Paper Builder Online',
  electronVersion: sourcePackage.devDependencies.electron, asar: true, npmRebuild: false,
  directories: { output },
  files: ['online-main.cjs', 'online-config.json', 'online-offline.html', 'package.json', '!node_modules{,/**/*}'],
  win: { target: [{ target: 'dir', arch: ['x64'] }], signAndEditExecutable: false },
}));
const builder = path.join(root, 'node_modules/.bin', process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder');
execFileSync(builder, ['--projectDir', staging, '--config', config, '--win', '--x64', '--dir'], { stdio: 'inherit', cwd: root });
const appDir = path.join(output, 'win-unpacked');
if (!statSync(path.join(appDir, 'Textile Paper Builder Online.exe')).isFile()) throw new Error('Packaged app is missing.');
const installer = path.join(output, `Textile-Paper-Builder-Online-Setup-${version}-x64.exe`);
execFileSync(process.platform === 'win32' ? 'makensis.exe' : 'makensis', [
  `-DAPP_DIR=${appDir}`, `-DOUTPUT_FILE=${installer}`, `-DAPP_VERSION=${version}`,
  path.join(root, 'electron/online-installer.nsi'),
], { stdio: 'inherit' });
if (statSync(installer).size < 50 * 1024 * 1024) throw new Error('Installer is unexpectedly small.');
const hash = createHash('sha256').update(readFileSync(installer)).digest('hex');
writeFileSync(path.join(output, 'SHA256SUMS.txt'), `${hash}  ${path.basename(installer)}\n`);
writeFileSync(path.join(output, 'INSTALL-HINDI.txt'), `Textile Paper Builder Online ${version}
Windows 10/11, 64-bit x64 only. Windows 7/8 are not supported.

नया ऑनलाइन संस्करण: इंटरनेट और प्रकाशित सेवा आवश्यक हैं।
इंस्टॉल करने से पहले चल रहा Online ऐप बंद करें। Setup खोलें, Install करें,
फिर Desktop के Textile Paper Builder Online से अपना अकाउंट चुनकर प्रवेश करें।
पुराने offline setup का डेटा इसमें अपने-आप नहीं आएगा और मिटाया नहीं जाता।
वेब browser का स्थानीय डेटा भी अपने-आप इस ऐप में नहीं आता।

प्रकाशित वेब ऐप के बदलाव दोबारा खोलने पर मिलेंगे। Electron/Windows इंजन के
लिए नया installer चाहिए; native automatic updater अभी शामिल नहीं है।
डेटा sync की पुष्टि workspace में करें; केवल login होना पूर्ण backup नहीं है।
Internet बंद होने पर यह संस्करण काम करने की गारंटी नहीं देता।
OAuth/Google जैसे बाहरी login का इस desktop build में परीक्षण बाकी है।

Installer digitally signed नहीं है। Antivirus बंद न करें।
असली Windows PC पर install/uninstall और login अभी सत्यापित नहीं हैं।
SHA-256: ${hash}
`);
const downloads = path.join(root, 'public/downloads');
mkdirSync(downloads, { recursive: true });
const downloadLink = path.join(downloads, path.basename(installer));
if (existsSync(downloadLink)) {
  if (!lstatSync(downloadLink).isSymbolicLink()) throw new Error('Refusing to replace an existing non-symlink download.');
  unlinkSync(downloadLink);
}
symlinkSync(path.relative(downloads, installer), downloadLink);
console.log(`Installer ready: ${installer}\nSHA-256: ${hash}`);
