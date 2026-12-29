import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
} from 'class-validator';

export const entityTypes = ['hospital', 'clinic', 'lab', 'pharmacy'] as const;
export class CreateEntityDto {
  @ApiProperty({ enum: entityTypes }) @IsIn(entityTypes) type!: (typeof entityTypes)[number];
  @ApiProperty() @IsString() @MinLength(2) name!: string;
  @ApiProperty() @IsString() @MinLength(2) registeredName!: string;
}
export class CreateServiceDto {
  @ApiProperty() @IsString() @MinLength(2) name!: string;
  @ApiProperty() @IsString() description!: string;
  @ApiProperty() @IsString() @Matches(/^(0|[1-9][0-9]{0,17})$/) amount!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) @IsIn(['USD', 'ZWG']) currency!: 'USD' | 'ZWG';
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) durationMin?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) capacity?: number;
}
export class CreateProductDto {
  @ApiProperty() @IsString() @MinLength(2) name!: string;
  @ApiProperty() @IsString() description!: string;
  @ApiProperty() @IsString() category!: string;
  @ApiProperty() @IsString() @Matches(/^[1-9][0-9]{0,17}$/) amount!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) @IsIn(['USD', 'ZWG']) currency!: 'USD' | 'ZWG';
  @ApiProperty() @IsInt() @Min(0) quantity!: number;
}
export class InviteAffiliationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() type?: string;
  @ApiProperty({ enum: ['entity', 'provider'] }) @IsIn(['entity', 'provider']) targetType!:
    'entity' | 'provider';
  @ApiProperty() @IsString() targetId!: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() contact?: string;
}
export class LinkPharmacyVerificationDto {
  @ApiProperty() @IsString() @Matches(/^[0-9a-fA-F-]{36}$/) submissionId!: string;
}
export class InviteStaffDto {
  @ApiProperty() @IsString() @Matches(/^[0-9a-fA-F-]{36}$/) userId!: string;
  @ApiProperty({ enum: ['admin', 'staff'] }) @IsIn(['admin', 'staff']) role!: 'admin' | 'staff';
}
export class EntityResultDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() name!: string;
  @ApiProperty() registeredName!: string;
  @ApiProperty() pharmacyDepartmentStatus!: string;
}
export class MoneyDto {
  @ApiProperty() minorUnits!: string;
  @ApiProperty({ enum: ['USD', 'ZWG'] }) currency!: string;
}
export class InventoryResultDto {
  @ApiProperty() quantity!: number;
}
export class CatalogProductDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() description!: string;
  @ApiProperty() category!: string;
  @ApiProperty({ type: MoneyDto }) money!: MoneyDto;
  @ApiProperty({ type: () => InventoryResultDto }) inventory!: InventoryResultDto;
}
export class CatalogServiceDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: MoneyDto }) money!: MoneyDto;
}
export class CatalogEntityDto extends EntityResultDto {
  @ApiProperty({ type: [CatalogServiceDto] }) services!: CatalogServiceDto[];
  @ApiProperty({ type: [CatalogProductDto] }) products!: CatalogProductDto[];
}
export class EntityCatalogDto {
  @ApiProperty({ type: [CatalogEntityDto] }) items!: CatalogEntityDto[];
}

export class EntityMemberResultDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiProperty() role!: string;
  @ApiProperty() status!: string;
}
export class AffiliationResultDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional() targetEntityId?: string | null;
  @ApiPropertyOptional() targetUserId?: string | null;
}
export class EntityPortalDto {
  @ApiProperty({ type: EntityResultDto }) entity!: EntityResultDto;
  @ApiProperty({ type: [CatalogServiceDto] }) services!: CatalogServiceDto[];
  @ApiProperty({ type: [CatalogProductDto] }) products!: CatalogProductDto[];
  @ApiProperty({ type: [AffiliationResultDto] }) affiliations!: AffiliationResultDto[];
  @ApiProperty({ type: [EntityMemberResultDto] }) members!: EntityMemberResultDto[];
}

export class AffiliationInboxItemDto extends AffiliationResultDto {
  @ApiProperty({ type: Object }) sourceEntity!: { name: string; type: string };
  @ApiProperty() createdAt!: string;
}
export class AffiliationInboxDto {
  @ApiProperty({ type: [AffiliationInboxItemDto] }) items!: AffiliationInboxItemDto[];
}
