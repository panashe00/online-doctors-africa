'use client';
import { Button } from '../primitives';
import { DataView, Money } from './components';
import type { MoneyValue } from './money-format';

export type OrderCartItem = {
  id: string;
  name: string;
  quantity: number;
  unitPrice: MoneyValue;
};
export function OrderCart({
  state,
  labels,
  items = [],
  total,
  onRemove,
  onCheckout,
  onRetry,
}: {
  state: 'ready' | 'loading' | 'empty' | 'error' | 'offline';
  labels: { title: string; remove: string; checkout: string; total: string };
  items?: readonly OrderCartItem[];
  total?: MoneyValue;
  onRemove?: (id: string) => void;
  onCheckout?: () => void;
  onRetry?: () => void;
}) {
  const content = (
    <section aria-label={labels.title} className="grid gap-4">
      <ul className="divide-y rounded-md border">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="break-words font-semibold">{item.name}</p>
              <p className="text-sm text-text-muted">{item.quantity} × <Money value={item.unitPrice} /></p>
            </div>
            <Button
              type="button"
              variant="secondary"
              aria-label={`${labels.remove} ${item.name}`}
              onClick={() => onRemove?.(item.id)}
            >
              {labels.remove}
            </Button>
          </li>
        ))}
      </ul>
      {total && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <span className="font-semibold">{labels.total}</span>
          <Money value={total} />
        </div>
      )}
      {onCheckout && (
        <Button type="button" onClick={onCheckout}>
          {labels.checkout}
        </Button>
      )}
    </section>
  );
  return (
    <div className="grid gap-3">
      <h2 className="text-lg font-semibold">{labels.title}</h2>
      <DataView state={state} empty={null} onRetry={onRetry}>
        {content}
      </DataView>
    </div>
  );
}
