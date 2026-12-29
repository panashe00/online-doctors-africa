import { ApiProperty } from '@nestjs/swagger';
import { ConsentDecision, ConsentPurpose, DataSubjectRequestStatus, DataSubjectRequestType } from '@prisma/client';
import { IsEnum, IsUUID } from 'class-validator';

export class ConsentInput {
  @ApiProperty({ enum: ConsentPurpose }) @IsEnum(ConsentPurpose) purpose!: ConsentPurpose;
  @ApiProperty({ enum: ConsentDecision }) @IsEnum(ConsentDecision) decision!: ConsentDecision;
}

export class ConsentResult {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ConsentPurpose }) purpose!: ConsentPurpose;
  @ApiProperty({ enum: ConsentDecision }) decision!: ConsentDecision;
  @ApiProperty() noticeVersion!: string;
  @ApiProperty() createdAt!: string;
}

export class ConsentList {
  @ApiProperty({ type: [ConsentResult] }) items!: ConsentResult[];
}

export class PrivacyPolicyResult {
  @ApiProperty() consentNoticeText!: string;
  @ApiProperty() consentNoticeVersion!: string;
  @ApiProperty({ enum: ['disabled', 'guardian-required', 'counsel-configured'] }) minorConsentPolicy!: string;
  @ApiProperty() hostingRegion!: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'integer' } }) retentionPeriodsDays!: Record<string, number>;
}

export class DataSubjectRequestInput {
  @ApiProperty({ enum: DataSubjectRequestType }) @IsEnum(DataSubjectRequestType) type!: DataSubjectRequestType;
}

export class DataSubjectRequestStatusInput {
  @ApiProperty({ enum: DataSubjectRequestStatus }) @IsEnum(DataSubjectRequestStatus) status!: DataSubjectRequestStatus;
}

export class DataSubjectRequestResult {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: DataSubjectRequestType }) type!: DataSubjectRequestType;
  @ApiProperty({ enum: DataSubjectRequestStatus }) status!: DataSubjectRequestStatus;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
}

export class DataSubjectRequestList {
  @ApiProperty({ type: [DataSubjectRequestResult] }) items!: DataSubjectRequestResult[];
}

export class PrivacyIdInput {
  @ApiProperty({ format: 'uuid' }) @IsUUID() id!: string;
}
