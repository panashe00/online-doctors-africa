import { describe, expect, it } from 'vitest';
import { validateRequiredFields, missingDocuments } from './verification-validation';
import { navigationRegistry } from './navigation-registry';

describe('verification onboarding', () => {
  it('requires configured fields without treating zero or false as missing', () => {
    const fields = [
      { key: 'name', kind: 'text' as const, required: true },
      { key: 'formats', kind: 'multiselect' as const, required: true, options: ['chat'] },
      { key: 'years', kind: 'number' as const, required: true },
      { key: 'pickup', kind: 'boolean' as const, required: true },
      { key: 'fee', kind: 'money' as const, required: true },
    ];
    expect(
      validateRequiredFields(fields, {
        name: ' ',
        formats: [],
        years: 0,
        pickup: false,
        fee: { currency: 'USD' },
      })
    ).toEqual(['name', 'formats', 'fee']);
    expect(
      validateRequiredFields(fields, {
        name: 'A',
        formats: ['chat'],
        years: 0,
        pickup: false,
        fee: { currency: 'USD', minorUnits: 0 },
      })
    ).toEqual([]);
  });
  it('requires completed documents, including after a replacement fails', () => {
    expect(
      missingDocuments(
        [
          { key: 'license', required: true },
          { key: 'photo', required: false },
        ],
        [{ requirementKey: 'license', complete: false }]
      )
    ).toEqual(['license']);
  });
  it('exposes verification only in personal provider-capable contexts', () => {
    expect(navigationRegistry.patient).toContain('verification');
    expect(navigationRegistry.nurse).toContain('verification');
    expect(navigationRegistry.doctor_allied_health).toContain('verification');
    expect(navigationRegistry.entity_admin).not.toContain('verification');
    expect(navigationRegistry.platform_admin).not.toContain('verification');
  });
});
