import { ConflictException } from '@nestjs/common';
import type { VerificationStatus } from './verification.dto';

export type VerificationAction = 'submit' | 'request_info' | 'approve' | 'reject';
export const transitions: Readonly<
  Record<VerificationStatus, Partial<Record<VerificationAction, VerificationStatus>>>
> = {
  draft: { submit: 'submitted' },
  submitted: { request_info: 'needs_info', approve: 'approved', reject: 'rejected' },
  needs_info: { submit: 'submitted' },
  approved: {},
  rejected: {},
};
export function transition(
  status: VerificationStatus,
  action: VerificationAction
): VerificationStatus {
  const next = transitions[status]?.[action];
  if (!next) throw new ConflictException('Invalid verification transition');
  return next;
}
