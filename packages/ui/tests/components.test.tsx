import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ConfirmAction,
  DataView,
  FileUpload,
  SensitiveField,
  StatusBadge,
  StatusTimeline,
} from '../src/oda/components';
import { DashboardLayout, DataTable, defineWidgets } from '../src/layout';
import { defineStatuses } from '../src/oda/status-definition';

afterEach(cleanup);

describe('ODA interactions', () => {
  it('distinguishes reveal controls using their context', () => {
    render(
      <SensitiveField
        label="Provider name"
        value="Example"
        context="Result 2"
        onReveal={() => undefined}
      />
    );
    expect(screen.getByRole('button', { name: 'Reveal Provider name, Result 2' })).toBeTruthy();
  });
  it('masks sensitive values and invokes the audit hook on reveal', async () => {
    const reveal = vi.fn();
    const user = userEvent.setup();
    render(<SensitiveField label="Identifier" value="ODA-1042" onReveal={reveal} />);
    expect(screen.queryByText('ODA-1042')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reveal Identifier' }));
    expect(reveal).toHaveBeenCalledOnce();
    expect(screen.getByText('ODA-1042')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hide Identifier' }));
    expect(screen.queryByText('ODA-1042')).toBeNull();
  });
  it('requires confirmation and displays the amount and consequence', async () => {
    const confirm = vi.fn();
    const user = userEvent.setup();
    render(
      <ConfirmAction
        trigger="Refund"
        title="Confirm refund"
        consequence="Returns funds to the patient."
        amount={{ minorUnits: 1250, currency: 'USD' }}
        confirmLabel="Confirm"
        onConfirm={confirm}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Refund' }));
    expect(screen.getByRole('dialog').textContent).toContain('Returns funds');
    expect(screen.getByRole('dialog').textContent).toContain('12.50');
    expect(confirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
  });
  it('rejects invalid uploads before calling the upload handler', async () => {
    const upload = vi.fn();
    render(
      <FileUpload
        label="Referral"
        maxBytes={2}
        acceptedTypes={['application/pdf']}
        onUpload={upload}
      />
    );
    fireEvent.change(screen.getByLabelText('Referral'), {
      target: { files: [new File(['abc'], 'ref.pdf', { type: 'application/pdf' })] },
    });
    expect(screen.getByRole('alert').textContent).toContain('size limit');
    expect(upload).not.toHaveBeenCalled();
  });
  it('supports new status definitions and widgets without component changes', () => {
    const definitions = defineStatuses({
      checked: { label: 'Checked', tone: 'success', icon: 'check', description: 'Review complete' },
    });
    const registry = defineWidgets({
      newWidget: {
        title: 'New widget',
        content: <StatusBadge definitions={definitions} status="checked" />,
      },
    });
    render(
      <>
        <DashboardLayout title="Dashboard" registry={registry} widgets={[{ id: 'newWidget' }]} />
        <StatusTimeline definitions={definitions} steps={[{ id: 'checked' }]} current="checked" />
      </>
    );
    expect(screen.getByText('New widget')).toBeTruthy();
    expect(screen.getByText('Review complete')).toBeTruthy();
  });
  it('renders each data state', () => {
    const { rerender } = render(<DataView state="loading">Ready</DataView>);
    expect(screen.getByRole('status')).toBeTruthy();
    rerender(<DataView state="empty">Ready</DataView>);
    expect(screen.getByText('Nothing here yet')).toBeTruthy();
    rerender(<DataView state="error">Ready</DataView>);
    expect(screen.getByRole('alert')).toBeTruthy();
    rerender(<DataView state="offline">Ready</DataView>);
    expect(screen.getByText('You are offline')).toBeTruthy();
  });
  it('sorts, filters, and pages using one column definition', async () => {
    const user = userEvent.setup();
    render(
      <DataTable
        rows={[
          { id: '1', name: 'B' },
          { id: '2', name: 'A' },
        ]}
        columns={[
          { id: 'name', header: 'Name', cell: (row) => row.name, sortValue: (row) => row.name },
        ]}
        rowKey={(row) => row.id}
        filterText="Filter"
        filterValue={(row) => row.name}
        caption="Requests"
        pageSize={1}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(screen.getByText('A')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('B')).toBeTruthy();
    await user.type(screen.getByLabelText('Filter'), 'A');
    expect(screen.getByText('A')).toBeTruthy();
  });
});

it('keeps sensitive data masked if the audit hook fails', async () => {
  const user = userEvent.setup();
  render(
    <SensitiveField
      label="Identifier"
      value="ODA-1042"
      onReveal={async () => {
        throw new Error('Audit unavailable');
      }}
    />
  );
  await user.click(screen.getByRole('button', { name: 'Reveal Identifier' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByText('ODA-1042')).toBeNull();
});

it('keeps dialog focus within the confirmation and restores it on escape', async () => {
  const user = userEvent.setup();
  render(
    <ConfirmAction
      trigger="Refund"
      title="Confirm refund"
      consequence="Returns funds."
      confirmLabel="Confirm"
      onConfirm={() => undefined}
    />
  );
  const trigger = screen.getByRole('button', { name: 'Refund' });
  await user.click(trigger);
  expect(screen.getByRole('dialog')).toBeTruthy();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(document.activeElement).toBe(trigger);
});

it('provides labeled records for narrow data tables', () => {
  render(
    <DataTable
      compactAtNarrow
      rows={[{ id: '1', amount: 'USD 10.00' }]}
      columns={[{ id: 'amount', header: 'Amount', cell: (row) => row.amount }]}
      rowKey={(row) => row.id}
      filterText="Filter"
      filterValue={(row) => row.id}
      caption="Transactions"
    />
  );
  expect(screen.getByRole('list', { name: 'Transactions' })).toBeTruthy();
});

it('announces the current narrow sort direction', async () => {
  const user = userEvent.setup();
  render(
    <DataTable
      compactAtNarrow
      rows={[{ id: 'a' }, { id: 'b' }]}
      columns={[{ id: 'id', header: 'ID', cell: (row) => row.id, sortValue: (row) => row.id }]}
      rowKey={(row) => row.id}
      filterText="Filter"
      filterValue={(row) => row.id}
      caption="Records"
    />
  );
  const sort = screen.getByRole('button', { name: /sort by ID/i });
  await user.click(sort);
  expect(sort.getAttribute('aria-description')).toBe('Ascending');
  await user.click(sort);
  expect(sort.getAttribute('aria-description')).toBe('Descending');
});
