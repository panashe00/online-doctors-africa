import type { PrismaClient } from '@prisma/client';

const options = ['success', 'delayed_success', 'failure', 'timeout', 'pending_confirmation'].map(
  (value) => ({ value, labelKey: 'scenario_' + value })
);

export async function seedPaymentMethods(db: PrismaClient) {
  for (const [index, flow] of (['single', 'confirm'] as const).entries()) {
    const id = 'fake_' + flow;
    const fields = [
      {
        key: 'scenario',
        labelKey: 'scenario',
        type: 'select',
        options:
          flow === 'single' ? options.filter((o) => o.value !== 'pending_confirmation') : options,
      },
    ];
    await db.paymentMethodConfig.upsert({
      where: { id },
      create: { id, provider: 'fake', labelKey: id, fields, flow, sortOrder: index },
      update: { labelKey: id, fields, flow, sortOrder: index },
    });
  }
}
