import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ResponsiveGrid } from '../src/oda/responsive-grid';

describe('ResponsiveGrid', () => {
  it('keeps semantic list markup and an accessible label', () => {
    render(
      <ResponsiveGrid as="ul" aria-label="Available services">
        <li>Consultation</li>
      </ResponsiveGrid>
    );
    expect(screen.getByRole('list', { name: 'Available services' }).textContent).toContain(
      'Consultation'
    );
  });
});
