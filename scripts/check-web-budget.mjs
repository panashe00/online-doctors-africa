import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const root = 'apps/web/.next';
const manifest = JSON.parse(readFileSync(`${root}/build-manifest.json`, 'utf8'));
const app = JSON.parse(readFileSync(`${root}/app-build-manifest.json`, 'utf8'));
const limit = 250 * 1024;
for (const [route, assets] of Object.entries(app.pages)) {
  const files = new Set(
    [...manifest.rootMainFiles, ...assets].filter((file) => file.endsWith('.js'))
  );
  const bytes = [...files].reduce(
    (sum, file) => sum + gzipSync(readFileSync(`${root}/${file}`)).length,
    0
  );
  console.log(`${route}: ${(bytes / 1024).toFixed(1)} KiB gzip / 250 KiB`);
  if (bytes > limit) process.exitCode = 1;
}
