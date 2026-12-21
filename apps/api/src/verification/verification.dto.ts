import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const verificationStatuses = [
  'draft',
  'submitted',
  'needs_info',
  'approved',
  'rejected',
] as const;
export type VerificationStatus = (typeof verificationStatuses)[number];
export const fieldKinds = [
  'text',
  'number',
  'textarea',
  'select',
  'multiselect',
  'boolean',
  'money',
] as const;
export class RequirementFieldDto {
  @ApiProperty() @IsString() key!: string;
  @ApiProperty() @IsString() label!: string;
  @ApiProperty({ enum: fieldKinds }) @IsIn(fieldKinds) kind!: (typeof fieldKinds)[number];
  @ApiProperty() @IsBoolean() required!: boolean;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() options?: string[];
}
export class RequirementDocumentDto {
  @ApiProperty() @IsString() key!: string;
  @ApiProperty() @IsString() label!: string;
  @ApiProperty() @IsBoolean() required!: boolean;
  @ApiProperty({ type: [String] }) @IsArray() contentTypes!: string[];
  @ApiProperty() @IsInt() @Min(1) maxBytes!: number;
}
export class ProviderTypeDto {
  @ApiProperty() id!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ type: [RequirementFieldDto] }) fields!: RequirementFieldDto[];
  @ApiProperty({ type: [RequirementDocumentDto] }) documents!: RequirementDocumentDto[];
  @ApiProperty() recommendPrescribe!: boolean;
}
export class DraftDto {
  @ApiProperty() @IsString() @MaxLength(100) providerTypeId!: string;
  @ApiProperty({ type: 'object', additionalProperties: true }) @IsObject() values!: Record<
    string,
    unknown
  >;
}
export class UpdateDraftDto {
  @ApiProperty({ type: 'object', additionalProperties: true }) @IsObject() values!: Record<
    string,
    unknown
  >;
}
export class UploadDto {
  @ApiProperty() @IsString() @MaxLength(100) requirementKey!: string;
  @ApiProperty() @IsString() @MaxLength(100) contentType!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(50_000_000) size!: number;
}
export class UploadTicketDto {
  @ApiProperty() documentId!: string;
  @ApiProperty() url!: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } }) headers!: Record<
    string,
    string
  >;
}
export class DocumentDto {
  @ApiProperty() id!: string;
  @ApiProperty() requirementKey!: string;
  @ApiProperty() contentType!: string;
  @ApiProperty() size!: number;
  @ApiProperty() complete!: boolean;
}
export class SubmissionDto {
  @ApiProperty() id!: string;
  @ApiProperty() profileId!: string;
  @ApiProperty() providerTypeId!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) submittedAt!: string | null;
  @ApiProperty({ enum: verificationStatuses }) status!: VerificationStatus;
  @ApiProperty({ type: 'object', additionalProperties: true }) values!: Record<string, unknown>;
  @ApiProperty({ type: [DocumentDto] }) documents!: DocumentDto[];
  @ApiProperty() canPrescribe!: boolean;
  @ApiProperty() canRequestLabs!: boolean;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}
export class DecisionDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}
export class PermissionsDto {
  @ApiProperty() @IsBoolean() canPrescribe!: boolean;
  @ApiProperty() @IsBoolean() canRequestLabs!: boolean;
}
export class DownloadDto {
  @ApiProperty() url!: string;
}
export class ProviderTypesDto {
  @ApiProperty({ type: [ProviderTypeDto] }) items!: ProviderTypeDto[];
}
export class ReviewQueueDto {
  @ApiProperty({ type: [SubmissionDto] }) items!: SubmissionDto[];
}

export class NotificationDto {
  @ApiProperty() submissionId!: string;
  @ApiProperty({ enum: verificationStatuses }) status!: VerificationStatus;
}
export class NotificationsDto {
  @ApiProperty({ type: [NotificationDto] }) items!: NotificationDto[];
}
