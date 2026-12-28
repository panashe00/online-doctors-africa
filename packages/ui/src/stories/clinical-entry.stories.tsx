import { ClinicalEntryForm, FormularySelector } from '../oda/clinical-entry';
import type { DataState } from '../oda/components';

export default { title: 'Clinical entry' };
const states: DataState[] = ['ready', 'loading', 'empty', 'error', 'offline'];
export const EntryStates = {
  render: () => (
    <div className="space-y-4">
      {states.map((state) => (
        <ClinicalEntryForm
          key={state}
          state={state}
          fields={[{ key: 'content', label: 'Clinical note', multiline: true }]}
          labels={{ submit: 'Save note', pending: 'Saving note…', required: 'Required' }}
          onSubmit={async () => true}
        />
      ))}
    </div>
  ),
};
export const SelectorStates = {
  render: () => (
    <div className="space-y-4">
      {states.map((state) => (
        <FormularySelector
          key={state}
          label={'Medication ' + state}
          state={state}
          options={state === 'ready' ? [{ id: 'example', name: 'Example medication' }] : []}
          onSearch={() => undefined}
          onSelect={() => undefined}
          emptyLabel="No medications found"
          minimumQueryLabel="Type at least two characters to search."
        />
      ))}
    </div>
  ),
};
