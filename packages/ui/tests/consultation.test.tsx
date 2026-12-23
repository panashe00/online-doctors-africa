import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CountdownNotice } from '../src/oda/consultation';
import { WidgetFrame } from '../src/layout';

afterEach(cleanup);

describe('consultation accessibility', () => {
  it('labels the timer without announcing every tick', () => {
    render(<CountdownNotice label="Seconds remaining" remainingSeconds={12} expired="Expired" />);
    expect(screen.getByRole('timer', { name: 'Seconds remaining' }).getAttribute('aria-live')).toBe(
      'off'
    );
  });
  it('announces expiry', () => {
    render(<CountdownNotice label="Seconds remaining" remainingSeconds={0} expired="Expired" />);
    expect(screen.getByRole('status').textContent).toBe('Expired');
  });
  it('names the room and handles offline state', () => {
    const { rerender } = render(<WidgetFrame title="Room">Placeholder</WidgetFrame>);
    expect(screen.getByRole('heading', { name: 'Room' })).toBeTruthy();
    rerender(
      <WidgetFrame title="Room" state="offline">
        Placeholder
      </WidgetFrame>
    );
    expect(screen.queryByText('Placeholder')).toBeNull();
  });
});
