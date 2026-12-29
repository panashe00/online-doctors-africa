'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { paths } from '@oda/contracts';
import {
  Button,
  DataView,
  ErrorState,
  EmptyState,
  Inline,
  Money,
  OrderCart,
  PaymentFlow,
  PaymentSheet,
  PageHeader,
  ProfileCard,
  Stack,
  StatusBadge,
  WidgetFrame,
  ResponsiveGrid,
  defineStatuses as definePaymentStatuses,
  type PaymentFlowMethod,
  type PaymentFlowState,
} from '@oda/ui';
import { authApi } from './auth-client';
import { catalogViewState, orderListViewState, orderStatusDefinitions } from './order-presentation';
import {
  addCatalogItem,
  cartTotal,
  removeCatalogItem,
  type CatalogCartItem,
} from './order-cart-state';

export type PharmacyOption = { id: string; name: string; type: string; recommended: boolean };
export type EntityOrderActionStatus =
  'confirmed' | 'preparing' | 'ready' | 'dispatched' | 'delivered';
export function nextEntityOrderStatus(status: string): EntityOrderActionStatus | null {
  const next: Record<string, EntityOrderActionStatus> = {
    paid: 'confirmed',
    confirmed: 'preparing',
    preparing: 'ready',
    ready: 'dispatched',
    dispatched: 'delivered',
  };
  return next[status] ?? null;
}
export function prioritizeRecommendedPharmacies<T extends { recommended: boolean }>(
  items: readonly T[]
) {
  return [...items].sort((a, b) => Number(b.recommended) - Number(a.recommended));
}

type PaymentIntent =
  paths['/payments/{id}']['get']['responses'][200]['content']['application/json'];
type Order = {
  id: string;
  type: string;
  status: string;
  entityId: string;
  entityName?: string;
  minorUnits: string;
  currency: 'USD' | 'ZWG';
  events?: { createdAt: string }[];
  quote?: {
    status: string;
    minorUnits: string;
    currency: 'USD' | 'ZWG';
    items: { prescriptionItemId: string; minorUnits: string; availability: string }[];
  } | null;
};
function useOnline() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb);
      window.addEventListener('offline', cb);
      return () => {
        window.removeEventListener('online', cb);
        window.removeEventListener('offline', cb);
      };
    },
    () => navigator.onLine,
    () => true
  );
}
function useOrderStatuses() {
  const t = useTranslations('orders');
  const aliases: Record<string, string> = {
    quote_pending: 'quotePending',
    awaiting_payment: 'awaitingPayment',
  };
  return orderStatusDefinitions((key) => t(aliases[key] ?? key));
}
export function PatientOrdersScreen({ userId }: { userId: string }) {
  const t = useTranslations('orders');
  const format = useFormatter();
  const client = useQueryClient();
  const online = useOnline();
  const statuses = useOrderStatuses();
  const [cart, setCart] = useState<CatalogCartItem[]>([]);
  const [createFailed, setCreateFailed] = useState(false);
  const createKey = useRef({ identity: '', key: '' });
  const catalog = useQuery({
    queryKey: ['entities', 'catalog'],
    queryFn: async () => {
      const { data } = await authApi.GET('/entities/catalog');
      if (!data) throw new Error('catalog');
      return data;
    },
    retry: false,
  });
  const orders = useQuery({
    queryKey: ['orders', 'mine', userId],
    queryFn: async () => {
      const { data } = await authApi.GET('/orders/mine');
      if (!data) throw new Error('orders');
      return data;
    },
    retry: false,
  });
  const create = useMutation({
    mutationFn: async (item: {
      entityId: string;
      type: 'product_purchase' | 'service_booking';
      serviceId?: string;
      items?: { productId: string; quantity: number }[];
    }) => {
      const identity = JSON.stringify(item);
      if (createKey.current.identity !== identity) {
        createKey.current = { identity, key: crypto.randomUUID() };
      }
      const { data } = await authApi.POST('/orders', {
        params: { header: { 'idempotency-key': createKey.current.key } },
        body: {
          entityId: item.entityId,
          type: item.type,
          ...(item.serviceId ? { serviceId: item.serviceId } : {}),
          ...(item.items ? { items: item.items } : {}),
        },
      });
      if (!data) throw new Error('order');
      return data;
    },
    onSuccess: async () => {
      setCart([]);
      setCreateFailed(false);
      createKey.current = { identity: '', key: '' };
      await client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
    },
    onError: () => {
      setCreateFailed(true);
    },
  });
  const listingCount =
    catalog.data?.items.reduce(
      (count, entity) => count + entity.services.length + entity.products.length,
      0
    ) ?? 0;
  const state = catalogViewState({
    online,
    loading: catalog.isPending,
    failed: catalog.isError,
    listingCount,
  });
  return (
    <Stack>
      <PageHeader title={t('title')} />
      <DataView
        state={state}
        empty={<EmptyState title={t('emptyCatalog')} />}
        error={t('loadError')}
        onRetry={() => void catalog.refetch()}
      >
        <ResponsiveGrid>
          {catalog.data?.items.flatMap((entity) => [
            ...entity.services.map((service) => (
              <ProfileCard key={service.id} name={service.name} specialty={entity.name}>
                <Stack>
                  <p>{service.description}</p>
                  <Money
                    value={{
                      minorUnits: BigInt(service.money.minorUnits),
                      currency: service.money.currency,
                    }}
                  />
                  <Button
                    disabled={!online || create.isPending || cart.length > 0}
                    onClick={() =>
                      setCart(
                        addCatalogItem(cart, {
                          id: service.id,
                          entityId: entity.id,
                          kind: 'service',
                          name: service.name,
                          unitPrice: {
                            minorUnits: BigInt(service.money.minorUnits),
                            currency: service.money.currency,
                          },
                          quantity: 1,
                        })
                      )
                    }
                  >
                    {t('addToCart')}
                  </Button>
                </Stack>
              </ProfileCard>
            )),
            ...entity.products.map((product) => (
              <ProfileCard key={product.id} name={product.name} specialty={entity.name}>
                <Stack>
                  <p>{product.description}</p>
                  <Inline>
                    <Money
                      value={{
                        minorUnits: BigInt(product.money.minorUnits),
                        currency: product.money.currency,
                      }}
                    />
                    <span>{t('stock', { count: product.inventory.quantity })}</span>
                  </Inline>
                  <Button
                    disabled={
                      !online ||
                      product.inventory.quantity <
                        (cart.find((line) => line.id === product.id)?.quantity ?? 0) + 1 ||
                      create.isPending ||
                      (cart.length > 0 &&
                        (cart[0].kind !== 'product' ||
                          cart[0].entityId !== entity.id ||
                          cart[0].unitPrice.currency !== product.money.currency))
                    }
                    onClick={() =>
                      setCart(
                        addCatalogItem(cart, {
                          id: product.id,
                          entityId: entity.id,
                          kind: 'product',
                          name: product.name,
                          unitPrice: {
                            minorUnits: BigInt(product.money.minorUnits),
                            currency: product.money.currency,
                          },
                          quantity: 1,
                        })
                      )
                    }
                  >
                    {t('addToCart')}
                  </Button>
                </Stack>
              </ProfileCard>
            )),
          ])}
        </ResponsiveGrid>
      </DataView>
      <OrderCart
        state={!online ? 'offline' : cart.length ? 'ready' : 'empty'}
        labels={{
          title: t('cart'),
          remove: t('remove'),
          checkout: t('checkout'),
          total: t('total'),
        }}
        items={cart.map((item) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        }))}
        total={cartTotal(cart)}
        onRemove={(id) => setCart(removeCatalogItem(cart, id))}
        onCheckout={
          cart.length
            ? () =>
                create.mutate({
                  entityId: cart[0].entityId,
                  type: cart[0].kind === 'service' ? 'service_booking' : 'product_purchase',
                  ...(cart[0].kind === 'service'
                    ? { serviceId: cart[0].id }
                    : {
                        items: cart.map((item) => ({
                          productId: item.id,
                          quantity: item.quantity,
                        })),
                      }),
                })
            : undefined
        }
        onRetry={() => void catalog.refetch()}
      />
      {createFailed && (
        <ErrorState
          description={t('actionFailed')}
          onRetry={() =>
            create.mutate({
              entityId: cart[0]?.entityId ?? '',
              type: cart[0]?.kind === 'service' ? 'service_booking' : 'product_purchase',
              ...(cart[0]?.kind === 'service'
                ? { serviceId: cart[0].id }
                : { items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })) }),
            })
          }
        />
      )}
      <WidgetFrame
        title={t('orders')}
        state={orderListViewState({
          online,
          loading: orders.isPending,
          failed: orders.isError,
          itemCount: orders.data?.items.length ?? 0,
        })}
        empty={<EmptyState title={t('emptyOrders')} />}
        error={t('loadError')}
        onRetry={() => void orders.refetch()}
      >
        <DataView state="ready">
          <ResponsiveGrid>
            {orders.data?.items.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                statuses={statuses}
                userId={userId}
                formatDate={(value) => format.dateTime(new Date(value), { dateStyle: 'medium' })}
              />
            ))}
          </ResponsiveGrid>
        </DataView>
      </WidgetFrame>
    </Stack>
  );
}
function OrderCard({
  order,
  statuses,
  userId,
  formatDate,
}: {
  order: Order;
  statuses: ReturnType<typeof useOrderStatuses>;
  userId: string;
  formatDate: (value: string) => string;
}) {
  const t = useTranslations('orders');
  const client = useQueryClient();
  const quoteKey = useRef('');
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [quoteBusy, setQuoteBusy] = useState(false);
  return (
    <ProfileCard name={order.entityName ?? t('provider')} specialty={t('orderType_' + order.type)}>
      <Inline>
        <StatusBadge definitions={statuses} status={order.status} />
        <Money value={{ minorUnits: BigInt(order.minorUnits), currency: order.currency }} />
      </Inline>
      {order.events?.[0] && (
        <p className="text-sm text-text-muted">{formatDate(order.events[0].createdAt)}</p>
      )}
      {order.quote && (
        <Stack>
          <WidgetFrame title={t('quote')}>
            {order.quote.items.map((item, index) => (
              <Inline key={item.prescriptionItemId}>
                <span>
                  {t('quoteItem', {
                    number: index + 1,
                    availability: t('availability_' + item.availability),
                  })}
                </span>
                <Money
                  value={{ minorUnits: BigInt(item.minorUnits), currency: order.quote!.currency }}
                />
              </Inline>
            ))}
            <Money
              value={{ minorUnits: BigInt(order.quote.minorUnits), currency: order.quote.currency }}
            />
          </WidgetFrame>
        </Stack>
      )}
      {order.status === 'quoted' && (
        <Stack>
          {quoteFailed && <ErrorState description={t('actionFailed')} />}
          <Button
            disabled={quoteBusy}
            onClick={() => {
              setQuoteBusy(true);
              setQuoteFailed(false);
              if (!quoteKey.current) quoteKey.current = crypto.randomUUID();
              void (async () => {
                const result = await authApi.POST('/orders/{id}/accept-quote', {
                  params: {
                    path: { id: order.id },
                    header: { 'idempotency-key': quoteKey.current },
                  },
                });
                if (result.error) throw new Error('accept quote');
                quoteKey.current = '';
                await client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
              })()
                .catch(() => setQuoteFailed(true))
                .finally(() => setQuoteBusy(false));
            }}
          >
            {t('acceptQuote')}
          </Button>
        </Stack>
      )}
      {order.status === 'awaiting_payment' && <OrderPaymentSheet order={order} userId={userId} />}
    </ProfileCard>
  );
}

function OrderPaymentSheet({ order, userId }: { order: Order; userId: string }) {
  const t = useTranslations('orders');
  const payT = useTranslations('payments');
  const online = useOnline();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<PaymentFlowState>('choose');
  const [method, setMethod] = useState('');
  const [fields, setFields] = useState<Record<string, unknown>>({});
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [busy, setBusy] = useState(false);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const requestKey = useRef('');
  const confirmationKey = useRef('');
  const requestStorageKey = `oda:order-payment:${userId}:${order.id}`;
  const methodsQuery = useQuery({
    queryKey: ['payment-methods', userId],
    enabled: open,
    queryFn: async () => {
      const { data } = await authApi.GET('/payments/methods');
      if (!data) throw new Error('methods');
      return data.methods;
    },
    retry: false,
  });
  const poll = useQuery({
    queryKey: ['payment', userId, intent?.id],
    enabled:
      open && !!intent && ['created', 'pending', 'requires_confirmation'].includes(intent.status),
    queryFn: async () => {
      const { data } = await authApi.GET('/payments/{id}', {
        params: { path: { id: intent!.id } },
      });
      if (!data) throw new Error('payment');
      return data;
    },
    refetchInterval: 1500,
    retry: false,
  });
  useEffect(() => {
    if (poll.data) setIntent(poll.data);
  }, [poll.data]);
  useEffect(() => {
    if (!open || intent || requestKey.current) return;
    const saved = localStorage.getItem(requestStorageKey);
    if (!saved) return;
    requestKey.current = saved;
    void authApi
      .GET('/payments/requests/{key}', { params: { path: { key: saved } } })
      .then(({ data }) => {
        if (data) setIntent(data);
      });
  }, [open, intent, requestStorageKey]);
  useEffect(() => {
    if (!method && methodsQuery.data?.length) {
      const first = methodsQuery.data[0];
      setMethod(first.id);
      setFields(
        Object.fromEntries(
          first.fields.flatMap((field) =>
            field.type === 'select' && field.options?.length
              ? [[field.key, field.options[0].value]]
              : []
          )
        )
      );
    }
  }, [method, methodsQuery.data]);
  const label = (key: string) => (payT.has(key) ? payT(key) : key);
  const methods: PaymentFlowMethod[] = (methodsQuery.data ?? []).map((item) => ({
    id: item.id,
    label: label(item.labelKey),
    fields: item.fields.map((field) => ({
      key: field.key,
      label: label(field.labelKey),
      kind: field.type,
      required: true,
      options: field.options?.map((option) => option.value),
      optionLabels: Object.fromEntries(
        (field.options ?? []).map((option) => [option.value, label(option.labelKey)])
      ),
    })),
  }));
  const paymentStatuses = definePaymentStatuses({
    processing: {
      label: t('processing'),
      description: t('processing'),
      tone: 'pending',
      icon: 'clock',
    },
    created: { label: t('created'), description: t('created'), tone: 'pending', icon: 'clock' },
    pending: { label: t('pending'), description: t('pending'), tone: 'pending', icon: 'clock' },
    requires_confirmation: {
      label: t('requires_confirmation'),
      description: t('requires_confirmation'),
      tone: 'pending',
      icon: 'clock',
    },
    succeeded: {
      label: t('succeeded'),
      description: t('succeeded'),
      tone: 'success',
      icon: 'check',
    },
    failed: { label: t('failed'), description: t('failed'), tone: 'danger', icon: 'alert' },
    cancelled: {
      label: t('cancelled'),
      description: t('cancelled'),
      tone: 'neutral',
      icon: 'close',
    },
    expired: { label: t('expired'), description: t('expired'), tone: 'danger', icon: 'clock' },
  });
  const flow: PaymentFlowState = busy
    ? 'processing'
    : intent?.status === 'succeeded'
      ? 'success'
      : intent?.status === 'requires_confirmation'
        ? 'confirm'
        : intent && ['failed', 'cancelled', 'expired'].includes(intent.status)
          ? 'failure'
          : intent
            ? 'pending'
            : step;
  async function submit(confirm = false) {
    setBusy(true);
    setPaymentFailed(false);
    try {
      let next: PaymentIntent | undefined;
      if (confirm && intent) {
        if (!confirmationKey.current) confirmationKey.current = crypto.randomUUID();
        const result = await authApi.POST('/payments/{id}/confirm', {
          params: {
            path: { id: intent.id },
            header: { 'idempotency-key': confirmationKey.current },
          },
        });
        next = result.data;
      } else {
        if (!requestKey.current) requestKey.current = crypto.randomUUID();
        localStorage.setItem(requestStorageKey, requestKey.current);
        const result = await authApi.POST('/orders/{id}/pay', {
          params: { path: { id: order.id }, header: { 'idempotency-key': requestKey.current } },
          body: {
            method,
            currency: order.currency,
            minorUnits: order.minorUnits,
            fields: fields as Record<string, string>,
          },
        });
        next = result.data?.payment;
      }
      if (!next) throw new Error('payment');
      setIntent(next);
      if (next.status === 'succeeded' || ['failed', 'cancelled', 'expired'].includes(next.status)) {
        localStorage.removeItem(requestStorageKey);
        requestKey.current = '';
        confirmationKey.current = '';
      }
      await client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
    } catch {
      setStep('failure');
      setPaymentFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PaymentSheet
      open={open}
      onOpenChange={setOpen}
      trigger={<Button>{t('pay')}</Button>}
      title={t('paymentTitle')}
      description={t('paymentDescription')}
    >
      <DataView
        state={
          !online
            ? 'offline'
            : methodsQuery.isPending
              ? 'loading'
              : methodsQuery.isError
                ? 'error'
                : methods.length
                  ? 'ready'
                  : 'empty'
        }
        error={t('loadError')}
        empty={<EmptyState title={t('noPaymentMethods')} />}
        onRetry={() => void methodsQuery.refetch()}
      >
        {paymentFailed && (
          <ErrorState
            description={t('actionFailed')}
            onRetry={() => void submit(step === 'confirm')}
          />
        )}
        {poll.isError && (
          <ErrorState description={t('loadError')} onRetry={() => void poll.refetch()} />
        )}
        <PaymentFlow
          state={flow}
          methods={methods}
          selected={method}
          values={fields}
          amount={{ minorUnits: BigInt(order.minorUnits), currency: order.currency }}
          statuses={paymentStatuses}
          status={intent?.status}
          consequence={t('paymentConsequence')}
          labels={{
            method: t('method'),
            details: t('details'),
            review: t('review'),
            next: t('next'),
            back: t('back'),
            pay: t('confirm'),
            confirm: t('confirm'),
            retry: t('retry'),
            done: t('done'),
          }}
          onMethod={(id) => {
            setMethod(id);
            const selected = methodsQuery.data?.find((item) => item.id === id);
            setFields(
              Object.fromEntries(
                (selected?.fields ?? []).flatMap((field) =>
                  field.type === 'select' && field.options?.length
                    ? [[field.key, field.options[0].value]]
                    : []
                )
              )
            );
            setStep('details');
          }}
          onFields={setFields}
          onNext={() => setStep(step === 'choose' ? 'details' : 'review')}
          onBack={() => setStep(step === 'review' ? 'details' : 'choose')}
          onPay={() => void submit()}
          onConfirm={() => void submit(true)}
          onRetry={() => {
            setIntent(null);
            setStep('choose');
          }}
          onDone={() => {
            setOpen(false);
            void client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
          }}
          disabled={busy}
        />
      </DataView>
    </PaymentSheet>
  );
}
