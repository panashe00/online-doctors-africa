import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsString, IsUUID, MaxLength } from 'class-validator';
import { queueStatuses, type QueueStatus, type ConsultationFormat } from '@oda/contracts/queue';

export class JoinQueueDto {
  @ApiProperty() @IsUUID() doctorId!: string;
  @ApiProperty() @IsString() @MaxLength(120) serviceName!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) @IsIn(['USD', 'ZWG']) currency!: 'USD' | 'ZWG';
  @ApiProperty({ enum: ['video', 'audio', 'chat'] })
  @IsIn(['video', 'audio', 'chat'])
  format!: ConsultationFormat;
}
export class QueueFeeDto {
  @ApiProperty() minorUnits!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) currency!: 'USD' | 'ZWG';
}
export class QueueEntryDto {
  @ApiProperty() id!: string;
  @ApiProperty() doctorId!: string;
  @ApiProperty({ type: String, nullable: true }) consultationId!: string | null;
  @ApiProperty({ enum: queueStatuses }) status!: QueueStatus;
  @ApiProperty({ enum: ['video', 'audio', 'chat'] }) format!: ConsultationFormat;
  @ApiProperty({ type: QueueFeeDto }) fee!: QueueFeeDto;
  @ApiProperty({ type: Number, nullable: true }) position!: number | null;
  @ApiProperty({ type: String, nullable: true }) deadline!: string | null;
}
export class QueueListDto {
  @ApiPropertyOptional() wakeUp?: boolean;
  @ApiProperty({ type: [QueueEntryDto] }) items!: QueueEntryDto[];
}
