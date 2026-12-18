import type { StorybookConfig } from '@storybook/nextjs-vite';

const config: StorybookConfig = {
  framework: '@storybook/nextjs-vite',
  stories: ['../src/stories/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y'],
  staticDirs: [],
  core: { disableTelemetry: true },
};
export default config;
