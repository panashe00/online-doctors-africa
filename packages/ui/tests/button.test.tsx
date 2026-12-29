import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Button } from '../src/primitives';

afterEach(cleanup);

it('keeps disabled button labels readable while preserving native disabled semantics', () => {
  render(<Button disabled>Unavailable</Button>);
  const button = screen.getByRole('button', { name: 'Unavailable' });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(button.className).toContain('disabled:bg-surface-muted');
  expect(button.className).toContain('disabled:text-text-muted');
  expect(button.className).not.toContain('disabled:opacity-60');
});
