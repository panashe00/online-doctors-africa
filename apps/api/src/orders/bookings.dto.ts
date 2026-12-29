import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';

export class CreateBookingDto {
  @ApiProperty({ enum: ['in_person', 'home_visit'] }) @IsIn(['in_person', 'home_visit']) kind!: 'in_person' | 'home_visit';
  @ApiProperty() @IsUUID() providerId!: string;
  @ApiProperty() @IsUUID() serviceId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() slotId?: string;
  @ApiProperty() @IsString() @Length(5, 500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() preferredStartAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() preferredEndAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 500) exactAddress?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 120) maskedArea?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
}
export class DecisionDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 300) reason?: string;
}
export class ArrivalCodeDto {
  @ApiProperty() @IsString() @Matches(/^\d{6}$/) code!: string;
}
export class LocationPingDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) longitude!: number;
}
export class CreateSlotDto {
  @ApiProperty() @IsString() startsAt!: string;
  @ApiProperty() @IsString() endsAt!: string;
}
export class BookingSlotResultDto {
  @ApiProperty() id!: string;
  @ApiProperty() startsAt!: string;
  @ApiProperty() endsAt!: string;
}
export class BookingSlotsDto {
  @ApiProperty({ type: [BookingSlotResultDto] }) items!: BookingSlotResultDto[];
}
export class NearestNursesDto {
  @ApiProperty({ type: [Object] }) items!: { providerId: string; distanceMeters: number }[];
}
export class ActiveVisitsDto {
  @ApiProperty({ type: [Object] }) items!: { id: string; status: string; providerDisplayName: string; maskedArea?: string; preferredStartAt?: string; preferredEndAt?: string; trackingUpdatedAt?: string }[];
}
export class BookingTrackingDto {
  @ApiProperty() latitude!: number;
  @ApiProperty() longitude!: number;
  @ApiProperty() updatedAt!: string;
  @ApiPropertyOptional() distanceMeters?: number;
}
export class BookingResultDto {
  @ApiProperty() id!: string;
  @ApiProperty() orderId!: string;
  @ApiProperty() kind!: string;
  @ApiProperty() status!: string;
  @ApiProperty() providerId!: string;
  @ApiProperty() providerDisplayName!: string;
  @ApiProperty() serviceName!: string;
  @ApiProperty() reason!: string;
  @ApiProperty() minorUnits!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) currency!: 'USD' | 'ZWG';
  @ApiPropertyOptional() maskedArea?: string;
  @ApiPropertyOptional() exactAddress?: string;
  @ApiPropertyOptional() arrivalCode?: string;
  @ApiPropertyOptional() paymentDeadline?: string;
  @ApiPropertyOptional() preferredStartAt?: string;
  @ApiPropertyOptional() preferredEndAt?: string;
  @ApiPropertyOptional({ type: BookingTrackingDto }) tracking?: BookingTrackingDto;
  @ApiPropertyOptional({ type: Object, nullable: true }) slot?: { startsAt: string; endsAt: string } | null;
}
