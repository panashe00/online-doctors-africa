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
  WidgetFrame,
  ErrorState,
  FormField,
  Input,
  ResponsiveGrid,
  Select,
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
export function EntityPortal({
  entityId,
  section = 'team',
}: {
  entityId?: string;
  section?: 'team' | 'bookings';
}) {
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
  const [serviceName, setServiceName] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [serviceAmount, setServiceAmount] = useState('');
  const [serviceCurrency, setServiceCurrency] = useState<'USD' | 'ZWG'>('USD');
  const [productName, setProductName] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [productAmount, setProductAmount] = useState('');
  const [productCurrency, setProductCurrency] = useState<'USD' | 'ZWG'>('USD');
  const [productQuantity, setProductQuantity] = useState('0');
  const [staffAccountId, setStaffAccountId] = useState('');
  const [affiliationTargetId, setAffiliationTargetId] = useState('');
  const [affiliationTargetType, setAffiliationTargetType] = useState<'provider' | 'entity'>(
    'provider'
  );
  const [writeError, setWriteError] = useState(false);
  const [writeBusy, setWriteBusy] = useState(false);
  async function portalWrite(run: () => Promise<{ error?: unknown }>) {
    if (!entityId || !online) return;
    setWriteBusy(true);
    setWriteError(false);
    try {
      const result = await run();
      if (result.error) throw new Error('entity write');
      await client.invalidateQueries({ queryKey: ['entities', 'portal', entityId] });
    } catch {
      setWriteError(true);
    } finally {
      setWriteBusy(false);
    }
  }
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
    rejected: { label: t('rejected'), description: t('rejected'), tone: 'danger', icon: 'close' },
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
    failed: {
      label: ordersT('failed'),
      description: ordersT('failed'),
      tone: 'danger',
      icon: 'alert',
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
              <PageHeader title={portal.data.entity.name} />
              <StatusBadge
                definitions={statuses}
                status={portal.data.entity.pharmacyDepartmentStatus}
              />
            </Inline>
            {section === 'team' && (
              <Stack>
                {writeError && <ErrorState description={t('actionError')} />}
                <EntityAffiliationInbox online={online} statuses={statuses} />
                {portal.data.entity && (
                  <WidgetFrame
                    title={t('affiliations')}
                    action={
                      <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void portalWrite(() =>
                            authApi.POST('/entities/{id}/affiliations', {
                              params: { path: { id: portal.data!.entity.id } },
                              body: {
                                targetType: affiliationTargetType,
                                targetId: affiliationTargetId,
                                type: 'partner',
                              },
                            })
                          );
                        }}
                      >
                        <div className="flex gap-2" aria-label={t('targetType')}>
                          <Button
                            type="button"
                            variant={affiliationTargetType === 'provider' ? 'primary' : 'secondary'}
                            onClick={() => setAffiliationTargetType('provider')}
                          >
                            {t('providerTarget')}
                          </Button>
                          <Button
                            type="button"
                            variant={affiliationTargetType === 'entity' ? 'primary' : 'secondary'}
                            onClick={() => setAffiliationTargetType('entity')}
                          >
                            {t('entityTarget')}
                          </Button>
                        </div>
                        <FormField
                          id="affiliation-target"
                          label={
                            affiliationTargetType === 'provider'
                              ? t('providerTarget')
                              : t('entityTarget')
                          }
                        >
                          <Input
                            required
                            value={affiliationTargetId}
                            onChange={(event) => setAffiliationTargetId(event.target.value)}
                          />
                        </FormField>
                        <Button disabled={!online || writeBusy} type="submit">
                          {t('inviteAffiliation')}
                        </Button>
                      </form>
                    }
                  >
                    {portal.data.affiliations.length ? (
                      <Stack>
                        {portal.data.affiliations.map((affiliation) => (
                          <Inline key={affiliation.id}>
                            <span>
                              {affiliation.type === 'partner' ? t('partner') : affiliation.type}
                            </span>
                            <span>
                              {affiliation.targetEntityId ? t('entityTarget') : t('providerTarget')}
                            </span>
                            <StatusBadge definitions={statuses} status={affiliation.status} />
                          </Inline>
                        ))}
                      </Stack>
                    ) : (
                      <EmptyState title={t('noAffiliations')} />
                    )}
                  </WidgetFrame>
                )}
                {portal.data.entity && (
                  <WidgetFrame
                    title={t('staff')}
                    action={
                      <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void portalWrite(() =>
                            authApi.POST('/entities/{id}/staff', {
                              params: {
                                path: { id: portal.data!.entity.id },
                              },
                              body: { userId: staffAccountId, role: 'staff' },
                            })
                          );
                        }}
                      >
                        <FormField id="staff-account" label={t('accountId')}>
                          <Input
                            required
                            value={staffAccountId}
                            onChange={(event) => setStaffAccountId(event.target.value)}
                          />
                        </FormField>
                        <Button disabled={!online || writeBusy} type="submit">
                          {t('inviteStaff')}
                        </Button>
                      </form>
                    }
                  >
                    {portal.data.members.length ? (
                      <ResponsiveGrid as="ul">
                        {portal.data.members.map((member, index) => (
                          <li key={member.id}>
                            <ProfileCard
                              name={t('memberNumber', { number: index + 1 })}
                              specialty={member.role}
                            >
                              <StatusBadge definitions={statuses} status={member.status} />
                            </ProfileCard>
                          </li>
                        ))}
                      </ResponsiveGrid>
                    ) : (
                      <EmptyState title={t('emptyStaff')} />
                    )}
                  </WidgetFrame>
                )}
                {portal.data.entity && (
                  <WidgetFrame
                    title={t('services')}
                    action={
                      <ResponsiveGrid
                        as="form"
                        className="sm:grid-cols-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void portalWrite(() =>
                            authApi.POST('/entities/{id}/services', {
                              params: {
                                path: { id: portal.data!.entity.id },
                              },
                              body: {
                                name: serviceName,
                                description: serviceDescription,
                                amount: serviceAmount,
                                currency: serviceCurrency,
                              },
                            })
                          );
                        }}
                      >
                        <FormField id="service-name" label={t('name')}>
                          <Input
                            required
                            value={serviceName}
                            onChange={(event) => setServiceName(event.target.value)}
                          />
                        </FormField>
                        <FormField id="service-description" label={t('description')}>
                          <Input
                            required
                            value={serviceDescription}
                            onChange={(event) => setServiceDescription(event.target.value)}
                          />
                        </FormField>
                        <FormField id="service-amount" label={t('amount')}>
                          <Input
                            required
                            inputMode="numeric"
                            pattern="[0-9]+"
                            value={serviceAmount}
                            onChange={(event) => setServiceAmount(event.target.value)}
                          />
                        </FormField>
                        <FormField id="service-currency" label={t('currency')}>
                          <Select.Root
                            value={serviceCurrency}
                            onValueChange={(value) => setServiceCurrency(value as 'USD' | 'ZWG')}
                          >
                            <Select.Trigger>
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="USD">{t('currencyUSD')}</Select.Item>
                              <Select.Item value="ZWG">{t('currencyZWG')}</Select.Item>
                            </Select.Content>
                          </Select.Root>
                        </FormField>
                        <Button disabled={!online || writeBusy} type="submit">
                          {t('addService')}
                        </Button>
                      </ResponsiveGrid>
                    }
                  >
                    {portal.data.services.length ? (
                      <ResponsiveGrid as="ul">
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
                      </ResponsiveGrid>
                    ) : (
                      <EmptyState title={t('emptyServices')} />
                    )}
                  </WidgetFrame>
                )}
                {portal.data.entity && (
                  <WidgetFrame
                    title={t('products')}
                    action={
                      <ResponsiveGrid
                        as="form"
                        className="sm:grid-cols-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void portalWrite(() =>
                            authApi.POST('/entities/{id}/products', {
                              params: {
                                path: { id: portal.data!.entity.id },
                              },
                              body: {
                                name: productName,
                                description: productDescription,
                                category: productCategory,
                                amount: productAmount,
                                currency: productCurrency,
                                quantity: Number(productQuantity),
                              },
                            })
                          );
                        }}
                      >
                        <FormField id="product-name" label={t('name')}>
                          <Input
                            required
                            value={productName}
                            onChange={(event) => setProductName(event.target.value)}
                          />
                        </FormField>
                        <FormField id="product-description" label={t('description')}>
                          <Input
                            required
                            value={productDescription}
                            onChange={(event) => setProductDescription(event.target.value)}
                          />
                        </FormField>
                        <FormField id="product-category" label={t('category')}>
                          <Input
                            required
                            value={productCategory}
                            onChange={(event) => setProductCategory(event.target.value)}
                          />
                        </FormField>
                        <FormField id="product-amount" label={t('amount')}>
                          <Input
                            required
                            inputMode="numeric"
                            pattern="[1-9][0-9]*"
                            value={productAmount}
                            onChange={(event) => setProductAmount(event.target.value)}
                          />
                        </FormField>
                        <FormField id="product-currency" label={t('currency')}>
                          <Select.Root
                            value={productCurrency}
                            onValueChange={(value) => setProductCurrency(value as 'USD' | 'ZWG')}
                          >
                            <Select.Trigger>
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="USD">{t('currencyUSD')}</Select.Item>
                              <Select.Item value="ZWG">{t('currencyZWG')}</Select.Item>
                            </Select.Content>
                          </Select.Root>
                        </FormField>
                        <FormField id="product-quantity" label={t('quantity')}>
                          <Input
                            required
                            type="number"
                            min="0"
                            value={productQuantity}
                            onChange={(event) => setProductQuantity(event.target.value)}
                          />
                        </FormField>
                        <Button disabled={!online || writeBusy} type="submit">
                          {t('addProduct')}
                        </Button>
                      </ResponsiveGrid>
                    }
                  >
                    {portal.data.products.length ? (
                      <ResponsiveGrid as="ul">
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
                                <span>
                                  {t('quantityValue', { count: product.inventory.quantity })}
                                </span>
                              </Inline>
                            </ProfileCard>
                          </li>
                        ))}
                      </ResponsiveGrid>
                    ) : (
                      <EmptyState title={t('emptyProducts')} />
                    )}
                  </WidgetFrame>
                )}
              </Stack>
            )}
            <WidgetFrame
              title={t('orders')}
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
                <ResponsiveGrid>
                  {orders.data?.items.map((order: Order) => (
                    <EntityOrder
                      key={order.id}
                      order={order}
                      statusDefinitions={statuses}
                      date={format.dateTime(new Date(order.createdAt), { dateStyle: 'medium' })}
                      statusLabel={ordersT('status')}
                      onAdvance={async (status) => {
                        const result = await authApi.POST('/orders/{id}/status', {
                          params: {
                            path: { id: order.id },
                            header: { 'idempotency-key': crypto.randomUUID() },
                          },
                          body: { status },
                        });
                        if (result.error) throw new Error('status');
                        await client.invalidateQueries({
                          queryKey: ['orders', 'entity', entityId],
                        });
                      }}
                    />
                  ))}
                </ResponsiveGrid>
              </DataView>
            </WidgetFrame>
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
  const [failed, setFailed] = useState(false);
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
        {failed && <ErrorState description={t('actionError')} />}
        {next && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setFailed(false);
              void onAdvance(next)
                .catch(() => setFailed(true))
                .finally(() => setBusy(false));
            }}
          >
            {t('advanceStatus')}
          </Button>
        )}
      </Stack>
    </ProfileCard>
  );
}

export function AffiliationsInbox() {
  const t = useTranslations('entities');
  const online = useOnline();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['entities', 'affiliations', 'mine'],
    queryFn: async () => {
      const { data } = await authApi.GET('/entities/affiliations/mine');
      if (!data) throw new Error('affiliations');
      return data;
    },
    retry: false,
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const statuses = defineStatuses({
    pending: { label: t('pending'), description: t('pending'), tone: 'pending', icon: 'clock' },
    active: { label: t('active'), description: t('active'), tone: 'success', icon: 'check' },
    declined: { label: t('declined'), description: t('declined'), tone: 'danger', icon: 'close' },
  });
  async function respond(id: string, action: 'accept' | 'decline') {
    setBusyId(id);
    setFailed(false);
    try {
      const result = await authApi.POST(`/entities/affiliations/{id}/${action}`, {
        params: { path: { id } },
      });
      if (result.error) throw new Error('affiliation');
      await client.invalidateQueries({ queryKey: ['entities', 'affiliations', 'mine'] });
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }
  return (
    <Stack>
      <PageHeader title={t('affiliations')} />
      <DataView
        state={
          !online
            ? 'offline'
            : query.isPending
              ? 'loading'
              : query.isError
                ? 'error'
                : query.data?.items.length
                  ? 'ready'
                  : 'empty'
        }
        empty={<EmptyState title={t('noAffiliations')} />}
        error={t('loadError')}
        onRetry={() => void query.refetch()}
      >
        {failed && <ErrorState description={t('actionError')} />}
        <Stack>
          {query.data?.items.map((item) => (
            <ProfileCard key={item.id} name={item.sourceEntity.name} specialty={item.type}>
              <Inline>
                <StatusBadge definitions={statuses} status={item.status} />
                <Button
                  disabled={!online || busyId !== null}
                  onClick={() => void respond(item.id, 'accept')}
                >
                  {t('accept')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={!online || busyId !== null}
                  onClick={() => void respond(item.id, 'decline')}
                >
                  {t('decline')}
                </Button>
              </Inline>
            </ProfileCard>
          ))}
        </Stack>
      </DataView>
    </Stack>
  );
}

function EntityAffiliationInbox({
  online,
  statuses,
}: {
  online: boolean;
  statuses: ReturnType<typeof defineStatuses>;
}) {
  const t = useTranslations('entities');
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['entities', 'affiliations', 'mine'],
    queryFn: async () => {
      const { data } = await authApi.GET('/entities/affiliations/mine');
      if (!data) throw new Error('affiliations');
      return data;
    },
    retry: false,
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  async function respond(id: string, action: 'accept' | 'decline') {
    setBusyId(id);
    setFailed(false);
    try {
      const result = await authApi.POST(`/entities/affiliations/{id}/${action}`, {
        params: { path: { id } },
      });
      if (result.error) throw new Error('affiliation');
      await client.invalidateQueries({ queryKey: ['entities', 'affiliations', 'mine'] });
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }
  return (
    <WidgetFrame
      title={t('incomingAffiliations')}
      state={
        !online
          ? 'offline'
          : query.isPending
            ? 'loading'
            : query.isError
              ? 'error'
              : query.data?.items.length
                ? 'ready'
                : 'empty'
      }
      empty={<EmptyState title={t('noIncomingAffiliations')} />}
      error={t('loadError')}
      onRetry={() => void query.refetch()}
    >
      {failed && <ErrorState description={t('actionError')} />}
      <Stack>
        {query.data?.items.map((item) => (
          <ProfileCard key={item.id} name={item.sourceEntity.name} specialty={t('partner')}>
            <Inline>
              <StatusBadge definitions={statuses} status={item.status} />
              <Button
                disabled={!online || busyId !== null}
                onClick={() => void respond(item.id, 'accept')}
              >
                {t('accept')}
              </Button>
              <Button
                variant="secondary"
                disabled={!online || busyId !== null}
                onClick={() => void respond(item.id, 'decline')}
              >
                {t('decline')}
              </Button>
            </Inline>
          </ProfileCard>
        ))}
      </Stack>
    </WidgetFrame>
  );
}
