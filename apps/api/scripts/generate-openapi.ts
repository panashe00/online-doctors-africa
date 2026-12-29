import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createApp } from '../src/main';

async function generate(): Promise<void> {
  const { app, document } = await createApp();
  try {
    if (!document) throw new Error('OpenAPI generation requires a non-production environment');
    await app.init();
    const outputPath = resolve(process.cwd(), '../../packages/contracts/openapi.json');
    await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`);
    console.log(`Wrote ${outputPath}`);
  } finally {
    await app.close();
  }
}

void generate();
