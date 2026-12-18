'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AppShell,
  BalanceWidget,
  Button,
  DashboardLayout,
  Dialog,
  Select,
  UpcomingWidget,
  TasksWidget,
  ActivityWidget,
  defineWidgets,
  type NavigationRegistry,
} from '@oda/ui';

type Context = 'patient' | 'doctor';

export function DashboardDemo() {
  const t = useTranslations('demo');
  const [context, setContext] = useState<Context>('patient');
  const navigation: NavigationRegistry<Context> = {
    patient: [{ label: t('navigation'), href: '#main-content', current: true }],
    doctor: [{ label: t('navigation'), href: '#main-content', current: true }],
  };
  const registry = defineWidgets({
    upcoming: {
      title: t('upcoming'),
      content: (
        <UpcomingWidget
          empty={t('empty')}
          items={[{ id: 'visit', title: t('visit'), detail: t('visitDetail') }]}
        />
      ),
    },
    balance: {
      title: t('balance'),
      content: (
        <BalanceWidget
          pending={{ minorUnits: 1250, currency: 'USD' }}
          held={{ minorUnits: 500, currency: 'ZWG' }}
          available={{ minorUnits: 4200, currency: 'USD' }}
        />
      ),
    },
    tasks: {
      title: t('tasks'),
      content: (
        <TasksWidget
          empty={t('empty')}
          items={[{ id: 'task', title: t('task'), detail: t('taskDetail') }]}
        />
      ),
    },
    activity: {
      title: t('activity'),
      content: (
        <ActivityWidget
          empty={t('empty')}
          items={[{ id: 'activity', title: t('activityItem'), detail: t('activityDetail') }]}
        />
      ),
    },
  });
  const widgets =
    context === 'patient'
      ? ([{ id: 'upcoming' }, { id: 'activity' }] as const)
      : ([{ id: 'tasks' }, { id: 'balance' }, { id: 'upcoming' }] as const);
  return (
    <AppShell
      context={context}
      navigation={navigation}
      contextSwitcher={
        <Select.Root value={context} onValueChange={(value) => setContext(value as Context)}>
          <Select.Trigger aria-label={t('switchContext')}>
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            <Select.Item value="patient">{t('patient')}</Select.Item>
            <Select.Item value="doctor">{t('doctor')}</Select.Item>
          </Select.Content>
        </Select.Root>
      }
      notifications={<span className="text-sm text-text-muted">{t('notifications')}</span>}
      emergency={
        <Dialog.Root>
          <Dialog.Trigger asChild>
            <Button variant="secondary">{t('emergency')}</Button>
          </Dialog.Trigger>
          <Dialog.Content>
            <Dialog.Title>{t('emergency')}</Dialog.Title>
            <Dialog.Description>{t('emergencyDescription')}</Dialog.Description>
          </Dialog.Content>
        </Dialog.Root>
      }
    >
      <DashboardLayout
        title={context === 'patient' ? t('patientTitle') : t('doctorTitle')}
        registry={registry}
        widgets={widgets}
      />
    </AppShell>
  );
}
