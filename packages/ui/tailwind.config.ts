import type { Config } from 'tailwindcss';

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx}', './.storybook/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'brand-soft': token('brand-soft'),
        'brand-accent': token('brand-accent'),
        'on-brand-soft': token('on-brand-soft'),
        surface: token('surface'),
        'surface-muted': token('surface-muted'),
        'surface-raised': token('surface-raised'),
        text: token('text'),
        'text-muted': token('text-muted'),
        action: token('action'),
        'on-action': token('on-action'),
        border: token('border'),
        focus: token('focus'),
        ...Object.fromEntries(
          ['success', 'pending', 'held', 'danger', 'info', 'neutral'].flatMap((tone) => [
            [`status-${tone}`, token(`status-${tone}`)],
            [`status-${tone}-surface`, token(`status-${tone}-surface`)],
          ])
        ),
      },
      fontFamily: { body: ['var(--font-body)'], display: ['var(--font-display)'] },
      fontSize: Object.fromEntries(
        ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl'].map((size) => [
          size,
          `var(--type-${size})`,
        ])
      ),
      spacing: Object.fromEntries(
        [0, 1, 2, 3, 4, 5, 6, 8, 10, 12].map((size) => [size, `var(--space-${size})`])
      ),
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        full: 'var(--radius-full)',
      },
      boxShadow: { sm: 'var(--elevation-1)', lg: 'var(--elevation-2)' },
      transitionDuration: { fast: 'var(--motion-fast)', normal: 'var(--motion-normal)' },
      minHeight: { touch: 'var(--touch-target)' },
      minWidth: { touch: 'var(--touch-target)' },
      zIndex: {
        dropdown: 'var(--z-dropdown)',
        overlay: 'var(--z-overlay)',
        dialog: 'var(--z-dialog)',
        toast: 'var(--z-toast)',
      },
    },
  },
  plugins: [],
};
export default config;
