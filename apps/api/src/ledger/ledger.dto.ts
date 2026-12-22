import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsString, IsUUID, Length, Matches } from 'class-validator';

export const currencies = ['USD', 'ZWG'] as const;
export type LedgerCurrency = (typeof currencies)[number];

export class MoneyDto {
  @ApiProperty({ enum: currencies }) currency!: LedgerCurrency;
  @ApiProperty({ description: 'Integer minor units as a decimal string' }) minorUnits!: string;
}
export class LedgerWriteDto {
  @ApiProperty() @IsUUID() ownerId!: string;
  @ApiProperty({ enum: currencies }) @IsIn(currencies) currency!: LedgerCurrency;
  @ApiProperty() @IsString() @Matches(/^[1-9][0-9]{0,17}$/) minorUnits!: string;
  @ApiProperty() @IsString() @Length(3, 300) reason!: string;
}
export class AdjustmentDto extends LedgerWriteDto {
  @ApiProperty({ enum: ['credit', 'debit'] }) @IsIn(['credit', 'debit']) direction!:
    'credit' | 'debit';
}
export class RecipientRevealDto {
  @ApiProperty() @IsUUID() ownerId!: string;
}
export class LedgerResultDto {
  @ApiProperty() reference!: string;
}
export class BalanceDto {
  @ApiProperty({ enum: currencies }) currency!: LedgerCurrency;
  @ApiProperty() available!: string;
  @ApiProperty() held!: string;
  @ApiProperty() pending!: string;
}
export class LedgerHistoryDto {
  @ApiProperty() reference!: string;
  @ApiProperty() kind!: string;
  @ApiPropertyOptional({ enum: ['pending', 'finalized', 'cancelled'] }) status?:
    'pending' | 'finalized' | 'cancelled';
  @ApiProperty() createdAt!: string;
  @ApiProperty({ enum: currencies }) currency!: LedgerCurrency;
  @ApiProperty() minorUnits!: string;
  @ApiPropertyOptional() commissionMinorUnits?: string;
  @ApiPropertyOptional() grossMinorUnits?: string;
}
export class WalletViewDto {
  @ApiProperty({ type: [BalanceDto] }) balances!: BalanceDto[];
  @ApiProperty({ type: [LedgerHistoryDto] }) history!: LedgerHistoryDto[];
}
export class LedgerExplorerDto {
  @ApiProperty({ type: [LedgerHistoryDto] }) items!: LedgerHistoryDto[];
}

export class JournalLineDto {
  @ApiProperty() accountType!: string;
  @ApiProperty() minorUnits!: string;
}
export class JournalDetailDto extends LedgerHistoryDto {
  @ApiProperty({ type: [JournalLineDto] }) lines!: JournalLineDto[];
  @ApiPropertyOptional() reason?: string;
}
