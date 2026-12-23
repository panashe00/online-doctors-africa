import { PrismaClient } from '@prisma/client';

export async function seedEhr(db: PrismaClient) {
  // Illustrative catalog entries for local demonstrations only.
  for (const [code, name] of [
    ['DEMO-001', 'Paracetamol'],
    ['DEMO-002', 'Amoxicillin'],
    ['DEMO-003', 'Oral rehydration salts'],
  ]) {
    await db.formularyItem.upsert({ where: { code }, create: { code, name }, update: {} });
  }
}
