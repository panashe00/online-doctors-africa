import shared from '../../packages/ui/tailwind.config';
import type { Config } from 'tailwindcss';
const config: Config = {
  ...shared,
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
};
export default config;
