import type { LedgerCurrency } from '@prisma/client';

export type Movement = { accountId: string; currency: LedgerCurrency; amount: bigint };

export function validatePosting(currency: LedgerCurrency, lines: readonly Movement[]): void {
  if (lines.length < 2 || lines.some((line) => line.currency !== currency || line.amount === 0n))
    throw new Error('Invalid posting lines');
  if (lines.reduce((sum, line) => sum + line.amount, 0n) !== 0n)
    throw new Error('Posting must balance');
  if (
    lines.some((line) => line.amount < -9223372036854775808n || line.amount > 9223372036854775807n)
  )
    throw new Error('Posting amount exceeds database range');
}

export type PostingContext = {
  currency: LedgerCurrency;
  amount: bigint;
  from: string;
  to: string;
  revenue?: string;
  deferred?: string;
  commission?: bigint;
};
export interface PostingRule {
  readonly kind: string;
  lines(context: PostingContext): Movement[];
}

export abstract class TwoAccountRule implements PostingRule {
  abstract readonly kind: string;
  lines({ currency, amount, from, to }: PostingContext): Movement[] {
    if (amount <= 0n || from === to) throw new Error('Invalid transfer');
    return [
      { accountId: from, currency, amount: -amount },
      { accountId: to, currency, amount },
    ];
  }
}
export class TopUpRule extends TwoAccountRule {
  readonly kind = 'top_up';
}
export class TransferRule extends TwoAccountRule {
  readonly kind = 'transfer';
}
export class AdjustmentRule extends TwoAccountRule {
  readonly kind = 'adjustment';
}
function splitAmounts(context: PostingContext) {
  const { amount, commission, deferred } = context;
  if (
    amount <= 0n ||
    commission === undefined ||
    commission < 0n ||
    commission > amount ||
    !deferred
  )
    throw new Error('Invalid split');
  return { fee: commission, net: amount - commission };
}
export class CaptureRule implements PostingRule {
  readonly kind = 'capture';
  lines(context: PostingContext): Movement[] {
    const { fee, net } = splitAmounts(context);
    const { currency, amount, from, to, deferred } = context;
    return [
      { accountId: from, currency, amount: -amount },
      ...(net ? [{ accountId: to, currency, amount: net }] : []),
      ...(fee ? [{ accountId: deferred!, currency, amount: fee }] : []),
    ];
  }
}
export class FinalizationRule implements PostingRule {
  readonly kind = 'finalize';
  lines(context: PostingContext): Movement[] {
    const { fee, net } = splitAmounts(context);
    const { currency, from, to, revenue, deferred } = context;
    if (!revenue) throw new Error('Revenue account required');
    return [
      ...(net
        ? [
            { accountId: from, currency, amount: -net },
            { accountId: to, currency, amount: net },
          ]
        : []),
      ...(fee
        ? [
            { accountId: deferred!, currency, amount: -fee },
            { accountId: revenue, currency, amount: fee },
          ]
        : []),
    ];
  }
}
export class CancellationRule implements PostingRule {
  readonly kind = 'cancel';
  lines(context: PostingContext): Movement[] {
    const { fee, net } = splitAmounts(context);
    const { currency, amount, from, to, deferred } = context;
    return [
      ...(net ? [{ accountId: from, currency, amount: -net }] : []),
      ...(fee ? [{ accountId: deferred!, currency, amount: -fee }] : []),
      { accountId: to, currency, amount },
    ];
  }
}
export const POSTING_RULES = Symbol('POSTING_RULES');
export class PostingRegistry {
  private readonly rules: Map<string, PostingRule>;
  constructor(rules: readonly PostingRule[]) {
    this.rules = new Map(rules.map((rule) => [rule.kind, rule]));
    if (this.rules.size !== rules.length) throw new Error('Duplicate posting rule');
  }
  get(kind: string): PostingRule {
    const rule = this.rules.get(kind);
    if (!rule) throw new Error('Unknown posting rule');
    return rule;
  }
}
