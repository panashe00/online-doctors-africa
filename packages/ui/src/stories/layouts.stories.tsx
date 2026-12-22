import { useState } from 'react';
import {
  AppShell,
  BalanceWidget,
  Button,
  DashboardLayout,
  DataTable,
  Money,
  ReviewQueue,
  StatusBadge,
  defineStatuses,
  TasksWidget,
  defineWidgets,
} from '..';

export default { title: 'Layouts' };
const registry = defineWidgets({
  balance: {
    title: 'Balance',
    content: (
      <BalanceWidget
        pending={{ minorUnits: 1250, currency: 'USD' }}
        held={{ minorUnits: 500, currency: 'ZWG' }}
        available={{ minorUnits: 4200, currency: 'USD' }}
      />
    ),
  },
  tasks: {
    title: 'Tasks',
    content: <TasksWidget items={[{ id: '1', title: 'Review request' }]} empty="No tasks" />,
  },
  newWidget: { title: 'New widget', content: <p>Registered without changing the layout.</p> },
});
export const Dashboard = {
  render: () => (
    <DashboardLayout
      title="Doctor dashboard"
      registry={registry}
      widgets={[{ id: 'balance' }, { id: 'tasks' }, { id: 'newWidget' }]}
    />
  ),
};
export const Shell = {
  render: () => (
    <AppShell
      context="doctor"
      navigation={{ doctor: [{ label: 'Dashboard', href: '#main-content', current: true }] }}
      contextSwitcher={<span>Doctor</span>}
      notifications={<span>Notifications</span>}
      emergency={<Button variant="secondary">Emergency help</Button>}
    >
      <DashboardLayout title="Doctor dashboard" registry={registry} widgets={[{ id: 'tasks' }]} />
    </AppShell>
  ),
};
const reviewStatuses = defineStatuses({
  pending: { label: 'Pending', description: 'Awaiting review', tone: 'pending', icon: 'clock' },
  held: { label: 'Held', description: 'More information required', tone: 'held', icon: 'alert' },
});
export const ReviewLayout = {
  render: function ReviewStory() {
    const [selected, setSelected] = useState('1');
    return (
      <ReviewQueue
        items={[
          { id: '1', label: 'Request 1042', status: 'pending', subtitle: 'Submitted today' },
          { id: '2', label: 'Request 1043', status: 'held' },
        ]}
        selected={selected}
        renderStatus={(status) => <StatusBadge definitions={reviewStatuses} status={status} />}
        onSelect={setSelected}
        detailLabel="Request details"
        detail={<p>Request {selected}</p>}
      />
    );
  },
};
export const TableLayout = {
  render: () => (
    <DataTable
      rows={[
        { id: '1', name: 'Request 1042' },
        { id: '2', name: 'Request 1043' },
      ]}
      columns={[
        { id: 'name', header: 'Request', cell: (row) => row.name, sortValue: (row) => row.name },
        {
          id: 'actions',
          header: 'Actions',
          cell: () => <Button variant="secondary">Review</Button>,
        },
      ]}
      rowKey={(row) => row.id}
      filterText="Filter requests"
      filterValue={(row) => row.name}
      caption="Requests"
      pageSize={1}
    />
  ),
};

import { ServiceRailQueue } from '..';
import { consultationStatuses } from './fixtures';
export const ServiceRail = {
  render: function RailStory() {
    const [selected, setSelected] = useState('1');
    return (
      <ServiceRailQueue
        items={[
          {
            id: '1',
            title: 'Request 1042',
            subtitle: 'General consultation',
            status: <StatusBadge definitions={consultationStatuses} status="requested" />,
            timing: '12 min',
          },
          {
            id: '2',
            title: 'Request 1043',
            subtitle: 'Follow-up',
            status: <StatusBadge definitions={consultationStatuses} status="confirmed" />,
            timing: '5 min',
          },
        ]}
        selected={selected}
        onSelect={setSelected}
        detailLabel="Request details"
        detail={<p>Request {selected}</p>}
      />
    );
  },
};

export const ReviewListOnNarrow = {
  render: () => (
    <ReviewQueue
      narrow="list"
      items={[{ id: '1', label: 'Request 1042', status: 'pending', subtitle: 'Submitted today' }]}
      onSelect={() => {}}
      renderStatus={(status) => <StatusBadge definitions={reviewStatuses} status={status} />}
      detailLabel="Request details"
      detail={<p>Select a request to review.</p>}
    />
  ),
};
export const ReviewDetailOnNarrow = {
  render: () => (
    <ReviewQueue
      narrow="detail"
      selected="1"
      items={[{ id: '1', label: 'Request 1042', status: 'pending' }]}
      onSelect={() => {}}
      renderStatus={(status) => <StatusBadge definitions={reviewStatuses} status={status} />}
      detailLabel="Request details"
      detail={<p>Request 1042</p>}
    />
  ),
};
export const ReviewQueueEmpty = {
  render: () => (
    <ReviewQueue
      items={[]}
      onSelect={() => {}}
      detailLabel="Request details"
      detail={<p>Select a request to review.</p>}
    />
  ),
};

const transactionRows = [
  { id: '1', name: 'Capture', amount: 10000 },
  { id: '2', name: 'Top-up', amount: 20000 },
];
function NarrowTable({
  state = 'ready',
  empty = false,
}: {
  state?: 'ready' | 'loading' | 'error' | 'offline' | 'empty';
  empty?: boolean;
}) {
  return (
    <DataTable
      compactAtNarrow
      rows={empty ? [] : transactionRows}
      state={state}
      columns={[
        { id: 'name', header: 'Type', cell: (row) => row.name, sortValue: (row) => row.name },
        {
          id: 'amount',
          header: 'Amount',
          cell: (row) => <Money value={{ minorUnits: row.amount, currency: 'USD' }} />,
        },
      ]}
      rowKey={(row) => row.id}
      filterText="Filter transactions"
      filterValue={(row) => row.name}
      caption="Transactions"
    />
  );
}
export const NarrowTableReady = { render: () => <NarrowTable /> };
export const NarrowTableEmpty = { render: () => <NarrowTable empty /> };
export const NarrowTableLoading = { render: () => <NarrowTable state="loading" /> };
export const NarrowTableError = { render: () => <NarrowTable state="error" /> };
export const NarrowTableOffline = { render: () => <NarrowTable state="offline" /> };

export const PatientBalance = {
  render: () => (
    <BalanceWidget
      held={{ minorUnits: 500, currency: 'USD' }}
      available={{ minorUnits: 4200, currency: 'USD' }}
    />
  ),
};
export const ProviderBalance = {
  render: () => (
    <BalanceWidget
      pending={{ minorUnits: 1250, currency: 'USD' }}
      available={{ minorUnits: 4200, currency: 'USD' }}
    />
  ),
};
export const TableWithGuidance = {
  render: () => (
    <DataTable
      compactAtNarrow
      rows={[] as { id: string }[]}
      columns={[{ id: 'id', header: 'Reference', cell: (row) => row.id }]}
      rowKey={(row) => row.id}
      filterText="Filter by reference"
      filterValue={(row) => row.id}
      caption="History"
      empty={<p>No transactions yet. Complete a service to see earnings.</p>}
      filteredEmpty={<p>No matching references.</p>}
    />
  ),
};
