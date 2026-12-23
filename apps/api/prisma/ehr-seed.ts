import { createHash } from 'node:crypto';
import { PrismaClient, type LedgerAccountType } from '@prisma/client';
import { LocalFieldCipher } from '../src/ehr/field-cipher';

function demoId(label: string) {
  const hex = createHash('sha256')
    .update('oda-ehr-demo:' + label)
    .digest('hex')
    .slice(0, 32)
    .split('');
  hex[12] = '4';
  hex[16] = '8';
  const value = hex.join('');
  return [
    value.slice(0, 8),
    value.slice(8, 12),
    value.slice(12, 16),
    value.slice(16, 20),
    value.slice(20),
  ].join('-');
}

export async function seedEhr(db: PrismaClient, patientId: string, doctorUserId: string) {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Demo EHR seed is disabled in production');
  for (const [code, name] of [
    ['DEMO-001', 'Paracetamol'],
    ['DEMO-002', 'Amoxicillin'],
    ['DEMO-003', 'Oral rehydration salts'],
  ]) {
    await db.formularyItem.upsert({ where: { code }, create: { code, name }, update: {} });
  }
  const profile = await db.providerProfile.findUniqueOrThrow({
    where: { userId_providerTypeId: { userId: doctorUserId, providerTypeId: 'doctor' } },
  });
  const consultationId = demoId('consultation');
  if (await db.consultation.findUnique({ where: { id: consultationId } })) return;
  const key = process.env.EHR_FIELD_KEY
    ? Buffer.from(process.env.EHR_FIELD_KEY, 'base64')
    : createHash('sha256').update('oda-local-ehr-development-key-only').digest();
  const cipher = new LocalFieldCipher(key);
  key.fill(0);
  await db.$transaction(async (tx) => {
    const account = async (ownerId: string, type: LedgerAccountType) => {
      const ownerType = ownerId === 'platform' ? ('platform' as const) : ('user' as const);
      return tx.ledgerAccount.findUniqueOrThrow({
        where: { ownerType_ownerId_type_currency: { ownerType, ownerId, type, currency: 'USD' } },
      });
    };
    const wallet = await account(patientId, 'patient_wallet');
    const pending = await account(doctorUserId, 'provider_pending');
    const available = await account(doctorUserId, 'provider_available');
    const deferred = await account('platform', 'platform_deferred');
    const revenue = await account('platform', 'platform_revenue');
    const hold = await tx.ledgerHold.create({
      data: {
        patientId,
        providerId: profile.id,
        currency: 'USD',
        amount: 1000n,
        remaining: 0n,
        status: 'captured',
        reference: 'demo-ehr-hold',
      },
    });
    const earning = await tx.ledgerEarning.create({
      data: {
        holdId: hold.id,
        patientId,
        providerId: profile.id,
        currency: 'USD',
        gross: 1000n,
        commission: 100n,
        commissionBps: 1000,
        status: 'finalized',
      },
    });
    const post = async (kind: string, lines: { id: string; amount: bigint }[]) => {
      const journal = await tx.journalEntry.create({
        data: { kind, reference: earning.id, currency: 'USD' },
      });
      await tx.ledgerLine.createMany({
        data: lines.map((line) => ({
          accountId: line.id,
          amount: line.amount,
          currency: 'USD',
          journalId: journal.id,
        })),
      });
      for (const line of lines)
        await tx.accountBalance.update({
          where: { accountId: line.id },
          data: { balance: { increment: line.amount } },
        });
    };
    await post('capture', [
      { id: wallet.id, amount: -1000n },
      { id: pending.id, amount: 900n },
      { id: deferred.id, amount: 100n },
    ]);
    await post('finalize', [
      { id: pending.id, amount: -900n },
      { id: available.id, amount: 900n },
      { id: deferred.id, amount: -100n },
      { id: revenue.id, amount: 100n },
    ]);
    const entry = await tx.queueEntry.create({
      data: {
        doctorId: profile.id,
        patientId,
        format: 'chat',
        status: 'completed',
        currency: 'USD',
        minorUnits: 1000n,
        holdId: hold.id,
        earningId: earning.id,
      },
    });
    await tx.consultation.create({
      data: {
        id: consultationId,
        queueEntryId: entry.id,
        status: 'completed',
        startedAt: new Date(),
        endedAt: new Date(),
      },
    });
    const encounterId = demoId('encounter');
    const noteId = demoId('note');
    await tx.encounter.create({
      data: { id: encounterId, consultationId, patientId, doctorProfileId: profile.id },
    });
    await tx.clinicalNote.create({
      data: {
        id: noteId,
        encounterId,
        authorId: doctorUserId,
        content: cipher.encrypt('Synthetic demonstration consultation record.', 'note:' + noteId),
      },
    });
    await tx.ehrAuditLog.createMany({
      data: [
        { action: 'encounter.create', targetId: encounterId },
        { action: 'note.create', targetId: noteId },
      ].map((entry) => ({
        ...entry,
        actorId: doctorUserId,
        patientId,
        reason: 'demo_seed',
        outcome: 'allowed',
      })),
    });
    await tx.providerProfile.update({ where: { id: profile.id }, data: { canPrescribe: true } });
  });
}
