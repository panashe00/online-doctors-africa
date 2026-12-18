import type { Preview } from '@storybook/nextjs-vite';
import '../src/styles.css';

const preview: Preview = {
  parameters: {
    a11y: { test: 'error' },
    controls: { disable: true },
    layout: 'padded',
  },
};
export default preview;
