import { PrismaClient, type LedgerAccountType, type LedgerCurrency } from '@prisma/client';

export async function seedLedger(
  db: PrismaClient,
  patientId: string,
  providerUserId: string,
  entityId: string
) {
  await db.commissionPolicyRecord.upsert({
    where: { id: 'default' },
    create: { id: 'default', basisPoints: 1000 },
    update: {},
  });
  const provider = await db.providerProfile.upsert({
    where: { userId_providerTypeId: { userId: providerUserId, providerTypeId: 'doctor' } },
    create: { userId: providerUserId, providerTypeId: 'doctor' },
    update: {},
  });
  await db.$transaction(async (tx) => {
    async function account(ownerId: string, type: LedgerAccountType, currency: LedgerCurrency) {
      const ownerType =
        ownerId === 'platform'
          ? 'platform'
          : type === 'entity_pending' || type === 'entity_available'
            ? 'entity'
            : 'user';
      const key = { ownerType, ownerId, type, currency } as const;
      return (
        (await tx.ledgerAccount.findUnique({ where: { ownerType_ownerId_type_currency: key } })) ??
        tx.ledgerAccount.create({ data: key })
      );
    }
    async function post(
      kind: string,
      reference: string,
      currency: LedgerCurrency,
      lines: { id: string; amount: bigint }[]
    ) {
      if (await tx.journalEntry.findFirst({ where: { kind, reference } })) return;
      const journal = await tx.journalEntry.create({ data: { kind, reference, currency } });
      await tx.ledgerLine.createMany({
        data: lines.map(({ id, amount }) => ({
          accountId: id,
          amount,
          currency,
          journalId: journal.id,
        })),
      });
      for (const line of lines)
        await tx.accountBalance.update({
          where: { accountId: line.id },
          data: { balance: { increment: line.amount } },
        });
    }
    for (const currency of ['USD', 'ZWG'] as const) {
      const clearing = await account('platform', 'gateway_clearing', currency);
      const wallet = await account(patientId, 'patient_wallet', currency);
      await post('top_up', 'demo-wallet-' + patientId + '-' + currency, currency, [
        { id: clearing.id, amount: -50000n },
        { id: wallet.id, amount: 50000n },
      ]);
    }
    const clearing = await account('platform', 'gateway_clearing', 'USD');
    const pending = await account(providerUserId, 'provider_pending', 'USD');
    const available = await account(providerUserId, 'provider_available', 'USD');
    const revenue = await account('platform', 'platform_revenue', 'USD');
    const deferred = await account('platform', 'platform_deferred', 'USD');
    await post('top_up', 'demo-earnings-' + provider.id, 'USD', [
      { id: clearing.id, amount: -10000n },
      { id: available.id, amount: 9000n },
      { id: revenue.id, amount: 1000n },
    ]);
    const entityPending = await account(entityId, 'entity_pending', 'USD');
    const entityAvailable = await account(entityId, 'entity_available', 'USD');
    await post('top_up', 'demo-entity-earnings-' + entityId, 'USD', [
      { id: clearing.id, amount: -5000n },
      { id: entityPending.id, amount: 3000n },
      { id: entityAvailable.id, amount: 2000n },
    ]);
    const reference = 'demo-hold-' + patientId;
    if (!(await tx.ledgerHold.findFirst({ where: { reference } }))) {
      const wallet = await account(patientId, 'patient_wallet', 'USD');
      await tx.ledgerHold.create({
        data: {
          patientId,
          providerId: provider.id,
          currency: 'USD',
          amount: 2500n,
          remaining: 2500n,
          reference,
        },
      });
      const earning = await tx.ledgerEarning.create({
        data: {
          holdId: (await tx.ledgerHold.findFirstOrThrow({ where: { reference } })).id,
          patientId,
          providerId: provider.id,
          currency: 'USD',
          gross: 1000n,
          commission: 100n,
          commissionBps: 1000,
        },
      });
      await post('capture', earning.id, 'USD', [
        { id: wallet.id, amount: -1000n },
        { id: pending.id, amount: 900n },
        { id: deferred.id, amount: 100n },
      ]);
    }
    // Correct older local demo postings through a compensating journal.
    const hold = await tx.ledgerHold.findFirstOrThrow({ where: { reference } });
    const earning = await tx.ledgerEarning.findFirstOrThrow({ where: { holdId: hold.id } });
    const oldCapture = await tx.journalEntry.findFirst({
      where: { kind: 'capture', reference: earning.id },
      include: { lines: true },
    });
    if (oldCapture?.lines.some((line) => line.accountId === pending.id && line.amount === 1000n)) {
      await post('seed_correction', earning.id, 'USD', [
        { id: pending.id, amount: -100n },
        { id: deferred.id, amount: 100n },
      ]);
    }
  });
}
