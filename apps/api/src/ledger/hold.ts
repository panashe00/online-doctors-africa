export type HoldState = { remaining: bigint; status: 'active' | 'captured' | 'released' };
export function capture(hold: HoldState, amount: bigint): HoldState {
  if (hold.status !== 'active' || amount <= 0n || amount > hold.remaining)
    throw new Error('Invalid hold capture');
  const remaining = hold.remaining - amount;
  return { remaining, status: remaining === 0n ? 'captured' : 'active' };
}
export function release(hold: HoldState): HoldState {
  if (hold.status !== 'active') throw new Error('Invalid hold release');
  return { remaining: 0n, status: 'released' };
}
