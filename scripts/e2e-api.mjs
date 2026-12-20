import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdirSync, writeFileSync, appendFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const directory = resolve(root, 'test-results');
mkdirSync(directory, { recursive: true });
const codes = resolve(directory, 'identity-otp.log');
writeFileSync(codes, '', { mode: 0o600 });
const child = spawn(process.execPath, ['dist/main.js'], {
  cwd: resolve(root, 'apps/api'),
  env: { ...process.env, NODE_ENV: 'test' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
createInterface({ input: child.stdout }).on('line', (line) => {
  const match = line.match(/^Development OTP (\d{6})$/);
  if (match) appendFileSync(codes, `${match[1]}\n`, { mode: 0o600 });
  else process.stdout.write(`${line}\n`);
});
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => {
  try { unlinkSync(codes); } catch { /* The test runner may already have removed it. */ }
  process.exit(code ?? 1);
});
