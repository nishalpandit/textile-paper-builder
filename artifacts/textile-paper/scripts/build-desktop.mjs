import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { writeFileSync } from 'node:fs';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const accountUrl = process.env.DESKTOP_ACCOUNT_URL;
if (!accountUrl) {
  throw new Error('Publish the account service, then configure DESKTOP_ACCOUNT_URL with its permanent HTTPS origin before building a new Windows installer.');
}
const accountOrigin = new URL(accountUrl);
if (accountOrigin.protocol !== 'https:' || accountOrigin.hostname.endsWith('.replit.dev')
  || accountOrigin.pathname !== '/' || accountOrigin.username || accountOrigin.password
  || accountOrigin.search || accountOrigin.hash) {
  throw new Error('DESKTOP_ACCOUNT_URL must be a permanent HTTPS origin, not a development preview.');
}
writeFileSync(path.join(packageRoot, 'electron/online-config.json'), JSON.stringify({ accountUrl: accountOrigin.origin }));

execFileSync(command, ['run', 'build'], {
  cwd: packageRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DESKTOP_MODE: 'true',
    BASE_PATH: process.env.BASE_PATH || '/',
    PORT: process.env.PORT || '23593',
  },
});
