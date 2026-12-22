import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConsultationRoom, CountdownNotice } from '../src/oda/consultation';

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
    const { rerender } = render(<ConsultationRoom title="Room" description="Placeholder" />);
    expect(screen.getByRole('region', { name: 'Room' })).toBeTruthy();
    rerender(<ConsultationRoom title="Room" description="Placeholder" state="offline" />);
    expect(screen.queryByRole('region', { name: 'Room' })).toBeNull();
  });
});
