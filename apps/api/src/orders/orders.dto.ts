import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentIntentDto } from '../payments/payment.dto';

export const orderTypes = [
  'service_booking',
  'product_purchase',
  'prescription_fulfilment',
  'lab_request',
] as const;
export class OrderItemInput {
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty() @IsInt() @Min(1) quantity!: number;
}
export class CreateOrderDto {
  @ApiProperty({ enum: orderTypes }) @IsIn(orderTypes) type!: (typeof orderTypes)[number];
  @ApiProperty() @IsUUID() entityId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() serviceId?: string;
  @ApiPropertyOptional({ type: [OrderItemInput] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemInput)
  items?: OrderItemInput[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() prescriptionId?: string;
  @ApiPropertyOptional({ enum: ['pickup', 'delivery'] })
  @IsOptional()
  @IsIn(['pickup', 'delivery'])
  fulfillment?: 'pickup' | 'delivery';
}
export class PrescriptionQuoteItemDto {
  @ApiProperty() @IsUUID() prescriptionItemId!: string;
  @ApiProperty() @IsString() @Matches(/^(0|[1-9][0-9]{0,17})$/) minorUnits!: string;
  @ApiProperty({ enum: ['in_stock', 'substitute', 'unavailable'] })
  @IsIn(['in_stock', 'substitute', 'unavailable'])
  availability!: 'in_stock' | 'substitute' | 'unavailable';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) substitutionNotes?: string;
}
export class QuoteOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[1-9][0-9]{0,17}$/)
  minorUnits?: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) @IsIn(['USD', 'ZWG']) currency!: 'USD' | 'ZWG';
  @ApiPropertyOptional({ type: [PrescriptionQuoteItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PrescriptionQuoteItemDto)
  items?: PrescriptionQuoteItemDto[];
}
export class UpdateOrderStatusDto {
  @ApiProperty({
    enum: ['confirmed', 'preparing', 'ready', 'dispatched', 'delivered', 'cancelled'],
  })
  @IsIn(['confirmed', 'preparing', 'ready', 'dispatched', 'delivered', 'cancelled'])
  status!: string;
}
export class OrderResultDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() status!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() entityId!: string;
  @ApiProperty() minorUnits!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) currency!: string;
  @ApiPropertyOptional() prescriptionId?: string | null;
  @ApiPropertyOptional() paymentIntentId?: string | null;
  @ApiPropertyOptional() entityName?: string;
  @ApiPropertyOptional() fulfillment?: string | null;
  @ApiPropertyOptional({ type: () => [OrderItemResultDto] }) items?: OrderItemResultDto[];
  @ApiPropertyOptional({ type: () => [OrderEventResultDto] }) events?: OrderEventResultDto[];
  @ApiPropertyOptional({ type: () => OrderQuoteResultDto }) quote?: OrderQuoteResultDto | null;
}
export class OrderItemResultDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional() productId?: string | null;
  @ApiPropertyOptional() serviceId?: string | null;
  @ApiProperty() quantity!: number;
  @ApiProperty() unitMinorUnits!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) currency!: string;
}
export class OrderEventResultDto {
  @ApiProperty() action!: string;
  @ApiProperty() status!: string;
  @ApiProperty() createdAt!: string;
}
export class OrderQuoteItemResultDto extends PrescriptionQuoteItemDto {}
export class OrderQuoteResultDto {
  @ApiProperty() status!: string;
  @ApiProperty() minorUnits!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) currency!: string;
  @ApiProperty({ type: [OrderQuoteItemResultDto] }) items!: OrderQuoteItemResultDto[];
}
export class OrdersListDto {
  @ApiProperty({ type: [OrderResultDto] }) items!: OrderResultDto[];
}
export class QuoteItemsDto {
  @ApiProperty({ type: () => [QuoteItemContextDto] }) items!: QuoteItemContextDto[];
}
export class QuoteItemContextDto {
  @ApiProperty() prescriptionItemId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() dosage!: string;
  @ApiProperty() frequency!: string;
  @ApiProperty() duration!: string;
}
export class PharmacyOptionDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() type!: string;
  @ApiProperty() recommended!: boolean;
}
export class PharmacyListDto {
  @ApiProperty({ type: () => [PharmacyOptionDto] }) items!: PharmacyOptionDto[];
}
export class IdempotencyKeyDto {
  @ApiProperty() @IsString() @MinLength(8) key!: string;
}

export class OrderPaymentResultDto {
  @ApiProperty({ type: OrderResultDto }) order!: OrderResultDto;
  @ApiProperty({ type: PaymentIntentDto }) payment!: PaymentIntentDto;
}
