import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class EncounterInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() consultationId!: string;
}
export class NoteInput {
  @ApiProperty({ required: false, enum: ['note', 'diagnosis'] })
  @IsOptional()
  @IsIn(['note', 'diagnosis'])
  kind?: 'note' | 'diagnosis';
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(10000) content!: string;
}
export class VitalInput {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) measurement!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) value!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(50) unit!: string;
}
export class PrescriptionItemInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() formularyItemId!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) dosage!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) frequency!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) duration!: string;
}
export class PrescriptionInput {
  @ApiProperty({ type: [PrescriptionItemInput] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInput)
  items!: PrescriptionItemInput[];
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string;
}
export class GrantInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() nurseId!: string;
}
export class IdResult {
  @ApiProperty({ format: 'uuid' }) id!: string;
}
export class EncounterSummary extends IdResult {
  @ApiProperty({ format: 'uuid' }) consultationId!: string;
  @ApiProperty() createdAt!: string;
}
export class RecordList {
  @ApiProperty({ type: [EncounterSummary] }) items!: EncounterSummary[];
}
export class NoteResult extends IdResult {
  @ApiProperty({ enum: ['note', 'diagnosis'] }) kind!: 'note' | 'diagnosis';
  @ApiProperty() createdAt!: string;
  @ApiProperty() content!: string;
}
export class VitalResult extends IdResult {
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: VitalInput }) content!: VitalInput;
}
export class PrescriptionItemResult extends PrescriptionItemInput {
  @ApiProperty() name!: string;
}
export class PrescriptionResult extends IdResult {
  @ApiProperty() createdAt!: string;
  @ApiProperty() instructions!: string;
  @ApiProperty({ type: [PrescriptionItemResult] }) items!: PrescriptionItemResult[];
}
export class AttachmentResult extends IdResult {
  @ApiProperty() createdAt!: string;
  @ApiProperty() name!: string;
  @ApiProperty() contentType!: string;
}
export class RecordResult extends IdResult {
  @ApiProperty({ format: 'uuid' }) consultationId!: string;
  @ApiProperty() canPrescribe!: boolean;
  @ApiProperty() canWriteClinical!: boolean;
  @ApiProperty({ type: [NoteResult] }) notes!: NoteResult[];
  @ApiProperty({ type: [VitalResult] }) vitals!: VitalResult[];
  @ApiProperty({ type: [PrescriptionResult] }) prescriptions!: PrescriptionResult[];
  @ApiProperty({ type: [AttachmentResult] }) attachments!: AttachmentResult[];
}
export class VitalList {
  @ApiProperty({ type: [VitalResult] }) items!: VitalResult[];
}
export class FormularyItemResult extends IdResult {
  @ApiProperty() name!: string;
  @ApiProperty() code!: string;
}
export class FormularyList {
  @ApiProperty({ type: [FormularyItemResult] }) items!: FormularyItemResult[];
}
