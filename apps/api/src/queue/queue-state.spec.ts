import { transition } from './queue-state';

type State =
  | 'waiting'
  | 'ready'
  | 'ringing'
  | 'grace'
  | 'in_progress'
  | 'completed'
  | 'interrupted'
  | 'cancelled';
const allowed: Record<State, State[]> = {
  waiting: ['ready', 'cancelled', 'interrupted'],
  ready: ['ringing', 'cancelled', 'interrupted'],
  ringing: ['grace', 'in_progress', 'interrupted'],
  grace: ['ringing', 'interrupted'],
  in_progress: ['completed', 'interrupted'],
  completed: [],
  interrupted: [],
  cancelled: [],
};
describe('queue transitions', () => {
  for (const from of Object.keys(allowed) as State[]) {
    for (const to of Object.keys(allowed) as State[]) {
      it(
        from === to || allowed[from].includes(to)
          ? `allows ${from} to ${to}`
          : `rejects ${from} to ${to}`,
        () => {
          if (from === to || allowed[from].includes(to)) expect(transition(from, to)).toBe(to);
          else expect(() => transition(from, to)).toThrow();
        }
      );
    }
  }
});
