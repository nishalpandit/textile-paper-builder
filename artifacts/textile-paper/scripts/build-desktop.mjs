import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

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
