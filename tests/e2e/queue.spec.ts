import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createQueueDoctor } from '../../apps/api/prisma/queue-e2e-fixture';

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
async function focus(page: Page, target: ReturnType<Page['getByRole']>) {
  for (let i = 0; i < 200; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Control is not reachable by keyboard');
}
async function activate(page: Page, target: ReturnType<Page['getByRole']>) {
  await focus(page, target);
  await page.keyboard.press('Enter');
}

test('patient and doctor complete a captured consultation at 360px', async ({ browser }) => {
  test.setTimeout(180000);
  const fixture = await createQueueDoctor();
  const patientContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const doctorContext = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const patient = await patientContext.newPage();
  const doctor = await doctorContext.newPage();
  try {
    await login(patient, 'queue-' + randomUUID() + '@example.test', true);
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
    await expect(doctor.getByRole('option', { name: 'Doctor and allied health' })).toBeVisible();
    await doctor.keyboard.press('End');
    await expect(doctor.getByRole('option', { name: 'Doctor and allied health' })).toBeFocused();
    await doctor.keyboard.press('Enter');
    await expect(doctor.getByRole('heading', { name: 'Doctor and allied health' })).toBeVisible();
    await patient.goto('/workspace/patient/discovery');
    await patient.getByLabel('Search providers').fill(fixture.name);
    await patient.getByRole('button', { name: 'Apply filters' }).click();
    await patient
      .getByRole('link', { name: /View profile/ })
      .first()
      .click();
    await expect(
      patient.getByRole('button', { name: 'Join queue for Consultation' }).first()
    ).toBeVisible();
    await activate(
      patient,
      patient.getByRole('button', { name: 'Join queue for Consultation' }).first()
    );
    const joinResponse = patient.waitForResponse(
      (r) => r.url().endsWith('/api/queue/join') && r.request().method() === 'POST'
    );
    await activate(patient, patient.getByRole('button', { name: 'Confirm and join' }));
    const response = await joinResponse;
    expect(response.status(), await response.text()).toBe(201);
    await expect(patient.getByText('Queue position 1')).toBeVisible();
    await patient.screenshot({ path: 'docs/screenshots/queue-patient-360.png', fullPage: true });
    await expect(patient).toHaveTitle('Online Doctors Africa');
    expect((await new AxeBuilder({ page: patient }).analyze()).violations).toEqual([]);
    const cancel = patient.getByRole('button', { name: 'Cancel queue entry' });
    const target = await cancel.boundingBox();
    expect(target?.height).toBeGreaterThanOrEqual(44);
    await patientContext.setOffline(true);
    await expect(patient.getByText(/last updated/i)).toBeVisible();
    await expect(patient.getByText('Queue position 1')).toBeVisible();
    await expect(cancel).toBeDisabled();
    expect((await new AxeBuilder({ page: patient }).analyze()).violations).toEqual([]);
    await patientContext.setOffline(false);
    await expect(cancel).toBeEnabled();
    const socketOpened = doctor.waitForEvent('websocket', { timeout: 15000 });
    await doctor.goto('/workspace/doctor_allied_health/queue');
    const socket = await socketOpened;
    await expect(doctor.getByRole('button', { name: 'Call next patient' })).toBeVisible();
    await doctor.screenshot({ path: 'docs/screenshots/queue-doctor-360.png', fullPage: true });
    await expect(doctor).toHaveTitle('Online Doctors Africa');
    expect((await new AxeBuilder({ page: doctor }).analyze()).violations).toEqual([]);
    const liveUpdate = socket.waitForEvent('framereceived', {
      predicate: ({ payload }) => typeof payload === 'string' && payload.includes('queue.updated'),
      timeout: 15000,
    });
    await activate(doctor, doctor.getByRole('button', { name: 'Call next patient' }));
    await liveUpdate;
    await expect(patient.getByRole('button', { name: 'Answer call' })).toBeVisible();
    await activate(patient, patient.getByRole('button', { name: 'Answer call' }));
    await expect(doctor.getByRole('button', { name: 'Complete consultation' })).toBeVisible();
    expect((await new AxeBuilder({ page: doctor }).analyze()).violations).toEqual([]);
    await doctor.screenshot({ path: 'docs/screenshots/queue-room-360.png', fullPage: true });
    await activate(doctor, doctor.getByRole('button', { name: 'Complete consultation' }));
    await activate(doctor, doctor.getByRole('button', { name: 'Confirm completion' }));
    await expect(doctor.getByText('No patients in queue')).toBeVisible();
    await expect(patient.getByText('Completed', { exact: true })).toBeVisible();
  } finally {
    await patientContext.close();
    await doctorContext.close();
  }
});
