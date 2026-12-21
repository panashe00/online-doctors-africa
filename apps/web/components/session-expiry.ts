export const sessionExpiredEvent = 'oda:session-expired';

export function notifySessionExpired() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(sessionExpiredEvent));
}
