import { OrderCart } from '../oda/order-cart';

export default { title: 'ODA/Orders/Cart' };
const labels = { title: 'Your cart', remove: 'Remove', checkout: 'Checkout', total: 'Total' };
const items = [{ id: 'bandage', name: 'Bandage pack', quantity: 2, unitPrice: { minorUnits: 500, currency: 'USD' as const } }];

export const Ready = {
  render: () => <OrderCart state="ready" labels={labels} items={items} total={{ minorUnits: 1000, currency: 'USD' }} onRemove={() => undefined} onCheckout={() => undefined} />,
};
export const Empty = { render: () => <OrderCart state="empty" labels={labels} /> };
export const Loading = { render: () => <OrderCart state="loading" labels={labels} /> };
export const Error = { render: () => <OrderCart state="error" labels={labels} onRetry={() => undefined} /> };
export const Offline = { render: () => <OrderCart state="offline" labels={labels} onRetry={() => undefined} /> };
