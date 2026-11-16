import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync, statSync } from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(root, '../../generated-artifacts/windows-installer');
const appDir = path.join(output, 'win-unpacked');
if (!existsSync(path.join(appDir, 'Textile Paper Builder.exe'))) {
  throw new Error('Packaged Windows app is missing. Run desktop:installer from the package scripts.');
}
const installer = path.join(output, 'Textile-Paper-Builder-Setup-1.0.0-x64.exe');
execFileSync(process.platform === 'win32' ? 'makensis.exe' : 'makensis', [
  `-DAPP_DIR=${appDir}`,
  `-DOUTPUT_FILE=${installer}`,
  path.join(root, 'electron/installer.nsi'),
], { stdio: 'inherit' });
if (statSync(installer).size < 50 * 1024 * 1024) {
  throw new Error('The installer is unexpectedly small; the offline runtime may be missing.');
}
console.log(`Offline Windows installer: ${installer}`);
