export type StatusTone = 'neutral' | 'success' | 'pending' | 'held' | 'danger' | 'info';
export type StatusIcon = 'circle' | 'check' | 'clock' | 'lock' | 'alert' | 'close' | 'arrow';
export type StatusDefinition = {
  label: string;
  tone: StatusTone;
  icon: StatusIcon;
  description: string;
};
export type StatusDefinitions = Readonly<Record<string, StatusDefinition>>;

export function defineStatuses<const T extends StatusDefinitions>(definitions: T): T {
  return definitions;
}
export function getStatus(definitions: StatusDefinitions, key: string): StatusDefinition {
  const status = Object.hasOwn(definitions, key) ? definitions[key] : undefined;
  if (!status) throw new Error(`Unknown status: ${key}`);
  return status;
}
