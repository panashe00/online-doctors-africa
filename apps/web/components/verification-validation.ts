type Field = { key: string; kind: string; required: boolean; options?: readonly string[] };
type DocumentRequirement = { key: string; required: boolean };
type Document = { requirementKey: string; complete: boolean };

export function validateRequiredFields(fields: readonly Field[], values: Record<string, unknown>) {
  return fields
    .filter((field) => {
      const value = values[field.key];
      if (value == null || (typeof value === 'string' && !value.trim())) return field.required;
      if (field.kind === 'multiselect')
        return (
          !Array.isArray(value) ||
          (field.required && !value.length) ||
          value.some((item) => typeof item !== 'string' || !field.options?.includes(item))
        );
      if (field.kind === 'select')
        return typeof value !== 'string' || !field.options?.includes(value);
      if (field.kind === 'number')
        return typeof value !== 'number' || !Number.isFinite(value) || value < 0;
      if (field.kind === 'boolean') return typeof value !== 'boolean';
      if (field.kind === 'money') {
        if (typeof value !== 'object') return true;
        const money = value as { minorUnits?: number; currency?: string };
        return (
          !Number.isSafeInteger(money.minorUnits) ||
          (money.minorUnits ?? -1) < 0 ||
          !['USD', 'ZWG'].includes(money.currency ?? '')
        );
      }
      return typeof value !== 'string' || value.length > 5000;
    })
    .map((field) => field.key);
}
export function missingDocuments(
  requirements: readonly DocumentRequirement[],
  documents: readonly Document[]
) {
  return requirements
    .filter((r) => r.required && !documents.some((d) => d.requirementKey === r.key && d.complete))
    .map((r) => r.key);
}
