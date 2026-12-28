'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { paths } from '@oda/contracts';
import {
  Button,
  DataView,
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
  defineStatuses as definePaymentStatuses,
  type PaymentFlowMethod,
  type PaymentFlowState,
  defineStatuses,
} from '@oda/ui';
import { authApi } from './auth-client';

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
  return defineStatuses({
    draft: { label: t('draft'), description: t('draft'), tone: 'neutral', icon: 'circle' },
    quote_pending: {
      label: t('quotePending'),
      description: t('quotePending'),
      tone: 'pending',
      icon: 'clock',
    },
    quoted: { label: t('quoted'), description: t('quoted'), tone: 'pending', icon: 'clock' },
    awaiting_payment: {
      label: t('awaitingPayment'),
      description: t('awaitingPayment'),
      tone: 'pending',
      icon: 'clock',
    },
    paid: { label: t('paid'), description: t('paid'), tone: 'success', icon: 'check' },
    confirmed: {
      label: t('confirmed'),
      description: t('confirmed'),
      tone: 'success',
      icon: 'check',
    },
    preparing: {
      label: t('preparing'),
      description: t('preparing'),
      tone: 'pending',
      icon: 'clock',
    },
    ready: { label: t('ready'), description: t('ready'), tone: 'success', icon: 'check' },
    dispatched: {
      label: t('dispatched'),
      description: t('dispatched'),
      tone: 'pending',
      icon: 'clock',
    },
    delivered: {
      label: t('delivered'),
      description: t('delivered'),
      tone: 'success',
      icon: 'check',
    },
    cancelled: {
      label: t('cancelled'),
      description: t('cancelled'),
      tone: 'danger',
      icon: 'close',
    },
  });
}
export function PatientOrdersScreen({ userId }: { userId: string }) {
  const t = useTranslations('orders');
  const format = useFormatter();
  const client = useQueryClient();
  const online = useOnline();
  const statuses = useOrderStatuses();
  const [cart, setCart] = useState<{
    id: string;
    entityId: string;
    type: 'service_booking' | 'product_purchase';
    serviceId?: string;
    productId?: string;
    name: string;
    amount: bigint;
    currency: 'USD' | 'ZWG';
  } | null>(null);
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
      productId?: string;
    }) => {
      const { data } = await authApi.POST('/orders', {
        params: { header: { 'idempotency-key': crypto.randomUUID() } },
        body: {
          entityId: item.entityId,
          type: item.type,
          ...(item.serviceId ? { serviceId: item.serviceId } : {}),
          ...(item.productId ? { items: [{ productId: item.productId, quantity: 1 }] } : {}),
        },
      });
      if (!data) throw new Error('order');
      return data;
    },
    onSuccess: async () => {
      setCart(null);
      await client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
    },
  });
  const state =
    !online && !catalog.data
      ? 'offline'
      : catalog.isPending
        ? 'loading'
        : catalog.isError
          ? 'error'
          : catalog.data?.items.length
            ? 'ready'
            : 'empty';
  return (
    <Stack>
      <PageHeader title={t('title')} />
      <DataView
        state={state}
        empty={<EmptyState title={t('emptyCatalog')} />}
        error={t('loadError')}
        onRetry={() => void catalog.refetch()}
      >
        <div className="grid gap-4 sm:grid-cols-2">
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
                    disabled={!online || create.isPending}
                    onClick={() =>
                      setCart({
                        id: service.id,
                        entityId: entity.id,
                        type: 'service_booking',
                        serviceId: service.id,
                        name: service.name,
                        amount: BigInt(service.money.minorUnits),
                        currency: service.money.currency,
                      })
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
                    disabled={!online || product.inventory.quantity < 1 || create.isPending}
                    onClick={() =>
                      setCart({
                        id: product.id,
                        entityId: entity.id,
                        type: 'product_purchase',
                        productId: product.id,
                        name: product.name,
                        amount: BigInt(product.money.minorUnits),
                        currency: product.money.currency,
                      })
                    }
                  >
                    {t('addToCart')}
                  </Button>
                </Stack>
              </ProfileCard>
            )),
          ])}
        </div>
      </DataView>
      <OrderCart
        state={!online ? 'offline' : cart ? 'ready' : 'empty'}
        labels={{
          title: t('cart'),
          remove: t('remove'),
          checkout: t('checkout'),
          total: t('total'),
        }}
        items={
          cart
            ? [
                {
                  id: cart.id,
                  name: cart.name,
                  quantity: 1,
                  unitPrice: { minorUnits: cart.amount, currency: cart.currency },
                },
              ]
            : []
        }
        total={cart ? { minorUnits: cart.amount, currency: cart.currency } : undefined}
        onRemove={() => setCart(null)}
        onCheckout={
          cart
            ? () =>
                create.mutate({
                  entityId: cart.entityId,
                  type: cart.type,
                  serviceId: cart.serviceId,
                  productId: cart.productId,
                })
            : undefined
        }
        onRetry={() => void catalog.refetch()}
      />
      <section aria-labelledby="patient-orders-heading">
        <h2 id="patient-orders-heading" className="text-lg font-semibold">
          {t('orders')}
        </h2>
        <DataView
          state={
            !online && !orders.data
              ? 'offline'
              : orders.isPending
                ? 'loading'
                : orders.isError
                  ? 'error'
                  : orders.data?.items.length
                    ? 'ready'
                    : 'empty'
          }
          empty={<EmptyState title={t('emptyOrders')} />}
          error={t('loadError')}
          onRetry={() => void orders.refetch()}
        >
          <div className="grid gap-3">
            {orders.data?.items.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                statuses={statuses}
                userId={userId}
                formatDate={(value) => format.dateTime(new Date(value), { dateStyle: 'medium' })}
              />
            ))}
          </div>
        </DataView>
      </section>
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
          <h3 className="font-semibold">{t('quote')}</h3>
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
        </Stack>
      )}
      {order.status === 'quoted' && (
        <Button
          onClick={async () => {
            await authApi.POST('/orders/{id}/accept-quote', {
              params: {
                path: { id: order.id },
                header: { 'idempotency-key': crypto.randomUUID() },
              },
            });
            await client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
          }}
        >
          {t('acceptQuote')}
        </Button>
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
    try {
      let next: PaymentIntent | undefined;
      if (confirm && intent) {
        const result = await authApi.POST('/payments/{id}/confirm', {
          params: { path: { id: intent.id }, header: { 'idempotency-key': crypto.randomUUID() } },
        });
        next = result.data;
      } else {
        const result = await authApi.POST('/orders/{id}/pay', {
          params: { path: { id: order.id }, header: { 'idempotency-key': crypto.randomUUID() } },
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
      await client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
    } catch {
      setStep('failure');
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
