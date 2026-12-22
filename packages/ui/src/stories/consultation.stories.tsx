import { CountdownNotice, ConsultationRoom } from '../oda/consultation';
import type { DataState } from '../oda/components';

export default { title: 'Consultation' };
export const Countdown = {
  render: () => (
    <CountdownNotice label="Seconds remaining" remainingSeconds={30} expired="Window ended" />
  ),
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    if (!canvasElement.querySelector('[role="timer"][aria-label="Seconds remaining"]'))
      throw new Error('Timer needs a label');
  },
};
export const Expired = {
  render: () => (
    <CountdownNotice label="Seconds remaining" remainingSeconds={0} expired="Window ended" />
  ),
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    if (!canvasElement.querySelector('[role="status"]')) throw new Error('Expiry needs a status');
  },
};
export const RoomStates = {
  render: () => (
    <div className="grid gap-4">
      {(['ready', 'loading', 'empty', 'error', 'offline'] as DataState[]).map((state) => (
        <ConsultationRoom
          key={state}
          title="Consultation room"
          description="Placeholder session"
          state={state}
        />
      ))}
    </div>
  ),
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    if (!canvasElement.querySelector('section[aria-label="Consultation room"]'))
      throw new Error('Room needs a name');
  },
};
