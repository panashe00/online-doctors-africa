'use client';
import * as React from 'react';
import { ArrowDown, ArrowUp, Menu } from 'lucide-react';
import { Button, Input, Table } from '../primitives';
import {
  DataView,
  EmptyState,
  Money,
  MoneyBreakdown,
  PageHeader,
  ReviewQueueList,
  type DataState,
} from '../oda/components';
import { useUIStrings } from '../strings';
import { cn } from '../utils';
import type { MoneyValue } from '../oda/money-format';

export type NavigationItem = { label: string; href: string; current?: boolean };
export type NavigationRegistry<Role extends string> = Readonly<
  Record<Role, readonly NavigationItem[]>
>;
export function AppShell<Role extends string>({
  context,
  navigation,
  contextSwitcher,
  notifications,
  emergency,
  children,
}: {
  context: Role;
  navigation: NavigationRegistry<Role>;
  contextSwitcher: React.ReactNode;
  notifications: React.ReactNode;
  emergency: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useUIStrings();
  const links = navigation[context].map((item) => (
    <a
      key={item.href}
      href={item.href}
      aria-current={item.current ? 'page' : undefined}
      className={cn(
        'flex min-h-touch items-center rounded-sm px-3 text-sm font-semibold hover:bg-surface-muted',
        item.current && 'bg-status-success-surface text-status-success'
      )}
    >
      {item.label}
    </a>
  ));
  return (
    <div className="min-h-screen bg-surface-muted text-text">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-dialog focus:bg-surface focus:p-3"
      >
        {t.skip}
      </a>
      <header className="border-b bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <details className="relative md:hidden">
              <summary
                className="flex min-h-touch min-w-touch cursor-pointer items-center justify-center rounded-sm border"
                aria-label={t.navigation}
              >
                <Menu aria-hidden size={20} />
              </summary>
              <nav
                aria-label={t.navigation}
                className="absolute left-0 z-dropdown mt-1 grid min-w-48 gap-1 rounded-md border bg-surface p-2 shadow-lg"
              >
                {links}
              </nav>
            </details>
            {contextSwitcher}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {notifications}
            {emergency}
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-7xl">
        <nav
          aria-label={t.navigation}
          className="hidden w-56 shrink-0 gap-1 p-4 md:grid md:content-start"
        >
          {links}
        </nav>
        <main id="main-content" className="min-w-0 flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
export function WidgetFrame({
  title,
  action,
  state = 'ready',
  empty,
  error,
  onRetry,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  state?: DataState;
  empty?: React.ReactNode;
  error?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-md border bg-surface p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{title}</h2>
        {action}
      </div>
      <DataView state={state} empty={empty} error={error} onRetry={onRetry}>
        {children}
      </DataView>
    </section>
  );
}
export type WidgetDefinition = {
  title: string;
  content: React.ReactNode;
  action?: React.ReactNode;
  empty?: React.ReactNode;
  error?: string;
  onRetry?: () => void;
};
export type WidgetRegistry = Readonly<Record<string, WidgetDefinition>>;
export function defineWidgets<const T extends WidgetRegistry>(registry: T): T {
  return registry;
}
export function DashboardLayout<R extends WidgetRegistry>({
  title,
  description,
  registry,
  widgets,
}: {
  title: string;
  description?: string;
  registry: R;
  widgets: readonly { id: keyof R & string; state?: DataState }[];
}) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <div className="grid gap-4 lg:grid-cols-2">
        {widgets.map(({ id, state }) => {
          const widget = registry[id];
          return (
            <WidgetFrame
              key={id}
              title={widget.title}
              action={widget.action}
              state={state}
              empty={widget.empty}
              error={widget.error}
              onRetry={widget.onRetry}
            >
              {widget.content}
            </WidgetFrame>
          );
        })}
      </div>
    </div>
  );
}
export function BalanceWidget({
  pending,
  held,
  available,
}: {
  pending?: MoneyValue;
  held?: MoneyValue;
  available: MoneyValue;
}) {
  return <MoneyBreakdown pending={pending} held={held} available={available} />;
}
export function ItemListWidget({
  items,
  empty,
}: {
  items: readonly { id: string; title: string; detail?: string; amount?: MoneyValue }[];
  empty: string;
}) {
  if (!items.length) return <EmptyState title={empty} />;
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap justify-between gap-2 py-3">
          <div>
            <p className="font-semibold">{item.title}</p>
            {item.detail && <p className="text-sm text-text-muted">{item.detail}</p>}
          </div>
          {item.amount && <Money value={item.amount} />}
        </li>
      ))}
    </ul>
  );
}
export const UpcomingWidget = ItemListWidget;
export const TasksWidget = ItemListWidget;
export const ActivityWidget = ItemListWidget;
export function ListDetail({
  list,
  detail,
  detailLabel,
  narrow = 'both',
}: {
  narrow?: 'both' | 'list' | 'detail';
  list: React.ReactNode;
  detail: React.ReactNode;
  detailLabel: string;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
      <div className={narrow === 'detail' ? 'hidden min-w-0 lg:block' : 'min-w-0'}>{list}</div>
      <section
        aria-label={detailLabel}
        className={
          narrow === 'list'
            ? 'hidden min-w-0 rounded-md border bg-surface p-4 lg:block'
            : 'min-w-0 rounded-md border bg-surface p-4'
        }
      >
        {detail}
      </section>
    </div>
  );
}
export function ReviewQueue({
  items,
  selected,
  onSelect,
  detail,
  detailLabel,
  renderStatus,
  empty,
  narrow = 'both',
}: {
  items: readonly { id: string; label: string; status: string; subtitle?: string }[];
  selected?: string;
  onSelect: (id: string) => void;
  detail: React.ReactNode;
  detailLabel: string;
  renderStatus?: (status: string) => React.ReactNode;
  empty?: React.ReactNode;
  narrow?: 'both' | 'list' | 'detail';
}) {
  return (
    <ListDetail
      list={
        items.length ? (
          <ReviewQueueList
            items={items}
            selected={selected}
            onSelect={onSelect}
            renderStatus={renderStatus}
          />
        ) : (
          (empty ?? <EmptyState />)
        )
      }
      detail={detail}
      detailLabel={detailLabel}
      narrow={narrow}
    />
  );
}
export type TableColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
};
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  filterText,
  filterValue,
  pageSize = 10,
  compactAtNarrow = false,
  caption,
  state = 'ready',
  onRetry,
  empty,
  filteredEmpty,
}: {
  rows: readonly T[];
  columns: readonly TableColumn<T>[];
  rowKey: (row: T) => string;
  filterText: string;
  filterValue: (row: T) => string;
  pageSize?: number;
  compactAtNarrow?: boolean;
  caption: string;
  state?: DataState;
  onRetry?: () => void;
  empty?: React.ReactNode;
  filteredEmpty?: React.ReactNode;
}) {
  const t = useUIStrings();
  const [filter, setFilter] = React.useState('');
  const [sort, setSort] = React.useState<{ id: string; direction: 1 | -1 } | null>(null);
  const [page, setPage] = React.useState(0);
  const filtered = rows.filter((row) =>
    filterValue(row).toLocaleLowerCase().includes(filter.toLocaleLowerCase())
  );
  const column = columns.find((c) => c.id === sort?.id);
  const sorted = [...filtered];
  if (sort && column?.sortValue) {
    const value = column.sortValue;
    const direction = sort.direction;
    sorted.sort((a, b) => {
      const x = value(a),
        y = value(b);
      return (
        (typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y))) * direction
      );
    });
  }
  const size = Math.max(1, Math.floor(pageSize));
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const current = Math.min(page, pages - 1);
  function changeSort(id: string) {
    setSort((previous) => ({
      id,
      direction: previous?.id === id && previous.direction === 1 ? -1 : 1,
    }));
    setPage(0);
  }
  return (
    <DataView state={state} onRetry={onRetry}>
      <div className="space-y-3">
        <label className="block text-sm font-semibold">
          {filterText}
          <Input
            className="mt-1"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(0);
            }}
          />
        </label>
        {sorted.length ? (
          <>
            {compactAtNarrow && (
              <div className="space-y-3 sm:hidden">
                <div className="flex flex-wrap gap-2">
                  {columns
                    .filter((c) => c.sortValue)
                    .map((c) => (
                      <Button
                        key={c.id}
                        variant="secondary"
                        aria-pressed={sort?.id === c.id}
                        aria-label={`${t.sortBy} ${c.header}`}
                        aria-description={
                          sort?.id === c.id
                            ? sort.direction === 1
                              ? t.ascending
                              : t.descending
                            : undefined
                        }
                        onClick={() => changeSort(c.id)}
                      >
                        {c.header}
                        {sort?.id === c.id &&
                          (sort.direction === 1 ? (
                            <ArrowUp aria-hidden size={16} />
                          ) : (
                            <ArrowDown aria-hidden size={16} />
                          ))}
                        {sort?.id === c.id && (
                          <span className="sr-only">
                            {sort.direction === 1 ? t.ascending : t.descending}
                          </span>
                        )}
                      </Button>
                    ))}
                </div>
                <ul aria-label={caption} className="space-y-3">
                  {sorted.slice(current * size, (current + 1) * size).map((row) => (
                    <li key={rowKey(row)} className="rounded-sm border border-border p-3">
                      <dl className="space-y-2">
                        {columns.map((c) => (
                          <div
                            key={c.id}
                            className="flex flex-wrap items-baseline justify-between gap-2"
                          >
                            <dt className="text-sm font-semibold">{c.header}</dt>
                            <dd className="min-w-0 break-words text-sm">{c.cell(row)}</dd>
                          </div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className={cn('overflow-x-auto', compactAtNarrow && 'hidden sm:block')}>
              <Table>
                <caption className="sr-only">{caption}</caption>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th
                        key={c.id}
                        scope="col"
                        aria-sort={
                          sort?.id === c.id
                            ? sort.direction === 1
                              ? 'ascending'
                              : 'descending'
                            : undefined
                        }
                        className="border-b p-2"
                      >
                        {c.sortValue ? (
                          <Button variant="ghost" onClick={() => changeSort(c.id)}>
                            {c.header}
                          </Button>
                        ) : (
                          c.header
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sorted.slice(current * size, (current + 1) * size).map((row) => (
                    <tr key={rowKey(row)}>
                      {columns.map((c) => (
                        <td key={c.id} className="border-b p-2">
                          {c.cell(row)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                {t.previous}
              </Button>
              <span aria-live="polite">
                {t.page} {current + 1} / {pages}
              </span>
              <Button
                variant="secondary"
                disabled={current >= pages - 1}
                onClick={() => setPage(current + 1)}
              >
                {t.next}
              </Button>
            </div>
          </>
        ) : (
          ((filter ? filteredEmpty : empty) ?? <EmptyState />)
        )}
      </div>
    </DataView>
  );
}

// The service rail keeps queue status and timing aligned across review contexts.
export type ServiceRailItem = {
  id: string;
  title: string;
  subtitle?: React.ReactNode;
  status: React.ReactNode;
  timing: string;
};
export function ServiceRailQueue({
  items,
  selected,
  onSelect,
  detail,
  detailLabel,
  empty,
}: {
  items: readonly ServiceRailItem[];
  selected?: string;
  onSelect: (id: string) => void;
  detail: React.ReactNode;
  detailLabel: string;
  empty?: React.ReactNode;
}) {
  const list = items.length ? (
    <ul className="divide-y rounded-md border bg-surface">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            aria-pressed={selected === item.id}
            onClick={() => onSelect(item.id)}
            className={cn(
              'grid min-h-touch w-full gap-2 border-l-4 border-transparent p-3 text-left hover:bg-surface-muted sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center',
              selected === item.id && 'border-action bg-status-success-surface'
            )}
          >
            <span className="min-w-0">
              <span className="block font-semibold">{item.title}</span>
              {item.subtitle && (
                <span className="block text-sm text-text-muted">{item.subtitle}</span>
              )}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {item.status}
              <span className="text-sm text-text-muted">{item.timing}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  ) : (
    (empty ?? <EmptyState />)
  );
  return <ListDetail list={list} detail={detail} detailLabel={detailLabel} />;
}
