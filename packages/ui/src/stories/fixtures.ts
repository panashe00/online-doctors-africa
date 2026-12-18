import { defineStatuses } from '../oda/status-definition';

export const consultationStatuses = defineStatuses({
  requested: {
    label: 'Requested',
    tone: 'pending',
    icon: 'clock',
    description: 'Awaiting provider response',
  },
  confirmed: {
    label: 'Confirmed',
    tone: 'success',
    icon: 'check',
    description: 'Your consultation is booked',
  },
  completed: {
    label: 'Completed',
    tone: 'success',
    icon: 'check',
    description: 'Consultation finished',
  },
});
export const paymentStatuses = defineStatuses({
  held: { label: 'Held', tone: 'held', icon: 'lock', description: 'Funds are awaiting release' },
  released: {
    label: 'Available',
    tone: 'success',
    icon: 'check',
    description: 'Funds are available',
  },
});
