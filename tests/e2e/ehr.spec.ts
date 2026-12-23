import { test, expect, type Page, type Locator } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { createQueueDoctor } from '../../apps/api/prisma/queue-e2e-fixture';

async function focus(page: Page, target: Locator) {
  for (let i = 0; i < 250; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Control is not reachable by keyboard');
}
async function activate(page: Page, target: Locator) {
  await focus(page, target);
  await page.keyboard.press('Enter');
}
async function fill(page: Page, target: Locator, value: string) {
  await focus(page, target);
  await page.keyboard.type(value);
}
async function login(page: Page, email: string, signup = false) {
  await page.goto('/sign-in');
  if (signup) await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email or phone number').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('One-time code')).toBeVisible();
  const code = readFileSync('test-results/identity-otp.log', 'utf8').trim().split('\n').at(-1)!;
  await page.getByLabel('One-time code').fill(code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Patient', exact: true })).toBeVisible();
}
test('clinical record and prescription at 360px with keyboard navigation', async ({ browser }) => {
  test.setTimeout(180000);
  const fixture = await createQueueDoctor();
  const db = new PrismaClient();
  try {
    await db.providerProfile.update({
      where: { id: fixture.profileId },
      data: { canPrescribe: true },
    });
    await db.formularyItem.upsert({
      where: { code: 'E2E-EHR' },
      create: { code: 'E2E-EHR', name: 'Example formulary medicine' },
      update: {},
    });
  } finally {
    await db.$disconnect();
  }
  const patientContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const doctorContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const patient = await patientContext.newPage();
  const doctor = await doctorContext.newPage();
  try {
    await login(patient, 'ehr-' + randomUUID() + '@example.test', true);
    await patient.goto('/workspace/patient/wallet');
    await patient.getByRole('button', { name: 'Top up wallet' }).click();
    const topUp = patient.getByRole('dialog', { name: 'Wallet top-up' });
    await topUp.getByRole('radio', { name: 'Simulated single-step payment' }).check();
    await topUp.getByLabel('Amount in minor units').fill('20000');
    await topUp.getByRole('button', { name: 'Continue' }).click();
    await topUp.getByRole('button', { name: 'Continue' }).click();
    await topUp.getByRole('button', { name: 'Pay now' }).click();
    await expect(topUp.getByText('Payment successful')).toBeVisible();
    await topUp.getByRole('button', { name: 'Done' }).click();
    await login(doctor, fixture.email);
    const switcher = doctor.getByRole('combobox', { name: 'Switch account context' });
    await focus(doctor, switcher);
    await doctor.keyboard.press('Space');
    await doctor.keyboard.press('End');
    await expect(doctor.getByRole('option', { name: 'Doctor and allied health' })).toBeFocused();
    await doctor.keyboard.press('Enter');
    await patient.goto('/workspace/patient/discovery');
    await patient.getByLabel('Search providers').fill(fixture.name);
    await patient.getByRole('button', { name: 'Apply filters' }).click();
    await patient
      .getByRole('link', { name: /View profile/ })
      .first()
      .click();
    await activate(
      patient,
      patient.getByRole('button', { name: 'Join queue for Consultation' }).first()
    );
    await activate(patient, patient.getByRole('button', { name: 'Confirm and join' }));
    await doctor.goto('/workspace/doctor_allied_health/queue');
    await activate(doctor, doctor.getByRole('button', { name: 'Call next patient' }));
    await activate(patient, patient.getByRole('button', { name: 'Answer call' }));
    await activate(doctor, doctor.getByRole('button', { name: 'Open clinical record' }));
    await fill(
      doctor,
      doctor.getByRole('textbox', { name: 'Note', exact: true }),
      'Synthetic clinical note'
    );
    await activate(doctor, doctor.getByRole('button', { name: 'Save note' }));
    await fill(doctor, doctor.getByRole('textbox', { name: 'Measurement' }), 'Temperature');
    await fill(doctor, doctor.getByRole('textbox', { name: 'Value' }), '37');
    await fill(doctor, doctor.getByRole('textbox', { name: 'Unit' }), 'C');
    await activate(doctor, doctor.getByRole('button', { name: 'Save vital' }));
    const medication = doctor.getByRole('combobox', { name: 'Medication' });
    await fill(doctor, medication, 'Example formulary');
    await expect(doctor.getByRole('option', { name: 'Example formulary medicine' })).toBeVisible();
    await doctor.keyboard.press('ArrowDown');
    await doctor.keyboard.press('Enter');
    await fill(doctor, doctor.getByRole('textbox', { name: 'Dosage' }), 'Test dose');
    await fill(doctor, doctor.getByRole('textbox', { name: 'Frequency' }), 'Test frequency');
    await fill(doctor, doctor.getByRole('textbox', { name: 'Duration' }), 'Test duration');
    await activate(doctor, doctor.getByRole('button', { name: 'Review prescription' }));
    await activate(doctor, doctor.getByRole('button', { name: 'Issue prescription' }));
    await activate(
      doctor,
      doctor.getByRole('dialog').getByRole('button', { name: 'Issue prescription' })
    );
    await expect(doctor.getByRole('dialog')).toHaveCount(0);
    expect((await new AxeBuilder({ page: doctor }).analyze()).violations).toEqual([]);
    await doctor.screenshot({ path: 'docs/screenshots/ehr-console-360.png', fullPage: true });
    await patient.goto('/workspace/patient/records');
    await activate(patient, patient.getByRole('button', { name: 'Encounter 1' }));
    await expect(patient.getByRole('link', { name: 'Download prescription 1' })).toBeVisible();
    expect((await new AxeBuilder({ page: patient }).analyze()).violations).toEqual([]);
    await patient.screenshot({ path: 'docs/screenshots/ehr-records-360.png', fullPage: true });
    const download = patient.waitForEvent('download');
    await activate(patient, patient.getByRole('link', { name: 'Download prescription 1' }));
    expect((await download).suggestedFilename()).toMatch(/prescription-.*\.pdf/);
    await patientContext.setOffline(true);
    await expect(patient.getByText('You are offline')).toBeVisible();
  } finally {
    await patientContext.close();
    await doctorContext.close();
  }
});
