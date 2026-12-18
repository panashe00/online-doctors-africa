import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const rootEnv = resolve(process.cwd(), '../../.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const nextConfig: NextConfig = {
  transpilePackages: ['@oda/ui'],
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
};
export default createNextIntlPlugin('./i18n/request.ts')(nextConfig);
