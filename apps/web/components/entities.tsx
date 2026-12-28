'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';
import {
  Button,
  DataView,
  EmptyState,
  Inline,
  Money,
  PageHeader,
  ProfileCard,
  Stack,
  StatusBadge,
  defineStatuses,
} from '@oda/ui';
import { authApi } from './auth-client';
import { nextEntityOrderStatus, type EntityOrderActionStatus } from './orders';

type Order = {
  id: string;
  type: string;
  status: string;
  createdAt: string;
  minorUnits: string;
  currency: 'USD' | 'ZWG';
};
type Portal = {
  entity: { id: string; name: string; type: string; pharmacyDepartmentStatus: string };
  services: {
    id: string;
    name: string;
    description: string;
    money: { minorUnits: string; currency: 'USD' | 'ZWG' };
  }[];
  products: {
    id: string;
    name: string;
    description: string;
    category: string;
    money: { minorUnits: string; currency: 'USD' | 'ZWG' };
    inventory: { quantity: number };
  }[];
  affiliations: {
    id: string;
    type: string;
    status: string;
    targetEntityId?: string | null;
    targetUserId?: string | null;
  }[];
  members: { id: string; userId: string; role: string; status: string }[];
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
export function EntityPortal({ entityId }: { entityId?: string }) {
  const t = useTranslations('entities');
  const ordersT = useTranslations('orders');
  const format = useFormatter();
  const online = useOnline();
  const portal = useQuery({
    queryKey: ['entities', 'portal', entityId],
    queryFn: async () => {
      const { data } = await authApi.GET('/entities/portal');
      if (!data) throw new Error('portal');
      return data as Portal;
    },
    retry: false,
  });
  const client = useQueryClient();
  const orders = useQuery({
    queryKey: ['orders', 'entity', entityId],
    queryFn: async () => {
      const { data } = await authApi.GET('/orders/entity');
      if (!data) throw new Error('orders');
      return data;
    },
    retry: false,
  });
  const statuses = defineStatuses({
    invited: { label: t('invited'), description: t('invited'), tone: 'pending', icon: 'clock' },
    active: { label: t('active'), description: t('active'), tone: 'success', icon: 'check' },
    pending: { label: t('pending'), description: t('pending'), tone: 'pending', icon: 'clock' },
    declined: { label: t('declined'), description: t('declined'), tone: 'danger', icon: 'close' },
    revoked: { label: t('revoked'), description: t('revoked'), tone: 'danger', icon: 'close' },
    approved: { label: t('approved'), description: t('approved'), tone: 'success', icon: 'check' },
    none: { label: t('none'), description: t('none'), tone: 'neutral', icon: 'circle' },
    draft: {
      label: ordersT('draft'),
      description: ordersT('draft'),
      tone: 'neutral',
      icon: 'circle',
    },
    quote_pending: {
      label: ordersT('quotePending'),
      description: ordersT('quotePending'),
      tone: 'pending',
      icon: 'clock',
    },
    quoted: {
      label: ordersT('quoted'),
      description: ordersT('quoted'),
      tone: 'pending',
      icon: 'clock',
    },
    awaiting_payment: {
      label: ordersT('awaitingPayment'),
      description: ordersT('awaitingPayment'),
      tone: 'pending',
      icon: 'clock',
    },
    paid: { label: ordersT('paid'), description: ordersT('paid'), tone: 'success', icon: 'check' },
    confirmed: {
      label: ordersT('confirmed'),
      description: ordersT('confirmed'),
      tone: 'success',
      icon: 'check',
    },
    preparing: {
      label: ordersT('preparing'),
      description: ordersT('preparing'),
      tone: 'pending',
      icon: 'clock',
    },
    ready: {
      label: ordersT('ready'),
      description: ordersT('ready'),
      tone: 'success',
      icon: 'check',
    },
    dispatched: {
      label: ordersT('dispatched'),
      description: ordersT('dispatched'),
      tone: 'pending',
      icon: 'clock',
    },
    delivered: {
      label: ordersT('delivered'),
      description: ordersT('delivered'),
      tone: 'success',
      icon: 'check',
    },
    cancelled: {
      label: ordersT('cancelled'),
      description: ordersT('cancelled'),
      tone: 'danger',
      icon: 'close',
    },
  });
  const state = !online
    ? 'offline'
    : portal.isPending
      ? 'loading'
      : portal.isError
        ? 'error'
        : 'ready';
  return (
    <Stack>
      <PageHeader title={t('title')} />
      <DataView state={state} error={t('loadError')} onRetry={() => void portal.refetch()}>
        {portal.data && (
          <Stack>
            <Inline>
              <h2 className="text-lg font-semibold">{portal.data.entity.name}</h2>
              <StatusBadge
                definitions={statuses}
                status={portal.data.entity.pharmacyDepartmentStatus}
              />
            </Inline>
            <section>
              <h2 className="text-lg font-semibold">{t('staff')}</h2>
              {portal.data.members.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {portal.data.members.map((member) => (
                    <li key={member.id}>
                      <ProfileCard name={member.userId} specialty={member.role}>
                        <StatusBadge definitions={statuses} status={member.status} />
                      </ProfileCard>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title={t('emptyStaff')} />
              )}
            </section>
            <section>
              <h2 className="text-lg font-semibold">{t('services')}</h2>
              {portal.data.services.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {portal.data.services.map((service) => (
                    <li key={service.id}>
                      <ProfileCard name={service.name} specialty={service.description}>
                        <Money
                          value={{
                            minorUnits: BigInt(service.money.minorUnits),
                            currency: service.money.currency,
                          }}
                        />
                      </ProfileCard>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title={t('emptyServices')} />
              )}
            </section>
            <section>
              <h2 className="text-lg font-semibold">{t('products')}</h2>
              {portal.data.products.length ? (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {portal.data.products.map((product) => (
                    <li key={product.id}>
                      <ProfileCard name={product.name} specialty={product.category}>
                        <Inline>
                          <Money
                            value={{
                              minorUnits: BigInt(product.money.minorUnits),
                              currency: product.money.currency,
                            }}
                          />
                          <span>{t('quantityValue', { count: product.inventory.quantity })}</span>
                        </Inline>
                      </ProfileCard>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title={t('emptyProducts')} />
              )}
            </section>
            <section>
              <h2 className="text-lg font-semibold">{t('orders')}</h2>
              <DataView
                state={
                  !online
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
                <div className="grid gap-2 sm:grid-cols-2">
                  {orders.data?.items.map((order: Order) => (
                    <EntityOrder
                      key={order.id}
                      order={order}
                      statusDefinitions={statuses}
                      date={format.dateTime(new Date(order.createdAt), { dateStyle: 'medium' })}
                      statusLabel={ordersT('status')}
                      onAdvance={async (status) => {
                        await authApi.POST('/orders/{id}/status', {
                          params: {
                            path: { id: order.id },
                            header: { 'idempotency-key': crypto.randomUUID() },
                          },
                          body: { status },
                        });
                        await client.invalidateQueries({
                          queryKey: ['orders', 'entity', entityId],
                        });
                      }}
                    />
                  ))}
                </div>
              </DataView>
            </section>
          </Stack>
        )}
      </DataView>
    </Stack>
  );
}
function EntityOrder({
  order,
  statusDefinitions,
  date,
  statusLabel,
  onAdvance,
}: {
  order: Order;
  statusDefinitions: ReturnType<typeof defineStatuses>;
  date: string;
  statusLabel: string;
  onAdvance: (status: EntityOrderActionStatus) => Promise<void>;
}) {
  const next = nextEntityOrderStatus(order.status);
  const [busy, setBusy] = useState(false);
  const t = useTranslations('entities');
  return (
    <ProfileCard name={order.id.slice(0, 8)} specialty={order.type}>
      <Stack>
        <Inline>
          <span>{statusLabel}</span>
          <StatusBadge definitions={statusDefinitions} status={order.status} />
          <Money value={{ minorUnits: BigInt(order.minorUnits), currency: order.currency }} />
        </Inline>
        <span className="text-sm text-text-muted">{date}</span>
        {next && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onAdvance(next).finally(() => setBusy(false));
            }}
          >
            {t('advanceStatus')}
          </Button>
        )}
      </Stack>
    </ProfileCard>
  );
}
