import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsObject, IsString, Matches } from 'class-validator';
import { currencies, type LedgerCurrency } from '../ledger/ledger.dto';

export const paymentStatuses = [
  'created',
  'pending',
  'requires_confirmation',
  'succeeded',
  'failed',
  'cancelled',
  'expired',
] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];

export class PaymentFieldOptionDto {
  @ApiProperty() value!: string;
  @ApiProperty() labelKey!: string;
}
export class PaymentFieldDto {
  @ApiProperty() key!: string;
  @ApiProperty() labelKey!: string;
  @ApiProperty({ enum: ['select', 'text'] }) type!: 'select' | 'text';
  @ApiPropertyOptional({ type: [PaymentFieldOptionDto] }) options?: PaymentFieldOptionDto[];
}
export class PaymentMethodDto {
  @ApiProperty() id!: string;
  @ApiProperty() labelKey!: string;
  @ApiProperty({ enum: ['single', 'confirm'] }) flow!: 'single' | 'confirm';
  @ApiProperty({ type: [PaymentFieldDto] }) fields!: PaymentFieldDto[];
  @ApiProperty() supportsAuthCapture!: boolean;
  @ApiProperty() supportsPayout!: boolean;
}
export class PaymentMethodsDto {
  @ApiProperty({ type: [PaymentMethodDto] }) methods!: PaymentMethodDto[];
}
export class StartPaymentDto {
  @ApiProperty() @IsString() method!: string;
  @ApiProperty({ enum: currencies }) @IsIn(currencies) currency!: LedgerCurrency;
  @ApiProperty() @IsString() @Matches(/^[1-9][0-9]{0,17}$/) minorUnits!: string;
  @ApiProperty({ type: Object, additionalProperties: { type: 'string' } })
  @IsObject()
  fields!: Record<string, string>;
}
export class PaymentIntentDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: paymentStatuses }) status!: PaymentStatus;
  @ApiProperty({ enum: currencies }) currency!: LedgerCurrency;
  @ApiProperty() minorUnits!: string;
  @ApiProperty() method!: string;
  @ApiProperty() expiresAt!: string;
}
