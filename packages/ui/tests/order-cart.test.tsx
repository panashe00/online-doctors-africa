import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { OrderCart } from '../src/oda/order-cart';

afterEach(cleanup);

it('shows line totals and lets a keyboard user remove a cart item', async () => {
  const onRemove = vi.fn();
  const user = userEvent.setup();
  render(
    <OrderCart
      state="ready"
      labels={{ title: 'Cart', remove: 'Remove', checkout: 'Checkout', total: 'Total' }}
      items={[{ id: 'p1', name: 'Bandage', quantity: 2, unitPrice: { minorUnits: 300, currency: 'USD' } }]}
      total={{ minorUnits: 600, currency: 'USD' }}
      onRemove={onRemove}
    />
  );
  expect(screen.getByText(/USD.*6\.00/)).toBeTruthy();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove Bandage' }));
  await user.keyboard('{Enter}');
  expect(onRemove).toHaveBeenCalledWith('p1');
});

it('renders empty, loading, error and offline cart states', () => {
  const { rerender } = render(
    <OrderCart state="empty" labels={{ title: 'Cart', remove: 'Remove', checkout: 'Checkout', total: 'Total' }} />
  );
  expect(screen.getByText('Nothing here yet')).toBeTruthy();
  rerender(
    <OrderCart state="loading" labels={{ title: 'Cart', remove: 'Remove', checkout: 'Checkout', total: 'Total' }} />
  );
  expect(screen.getByRole('status')).toBeTruthy();
  rerender(
    <OrderCart state="error" labels={{ title: 'Cart', remove: 'Remove', checkout: 'Checkout', total: 'Total' }} />
  );
  expect(screen.getByRole('alert')).toBeTruthy();
  rerender(
    <OrderCart state="offline" labels={{ title: 'Cart', remove: 'Remove', checkout: 'Checkout', total: 'Total' }} />
  );
  expect(screen.getByRole('status').textContent).toContain('You are offline');
});
