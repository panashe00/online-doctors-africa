import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ArrayMaxSize,
  IsUUID,
  Matches,
} from 'class-validator';

export const discoveryCurrencies = ['USD', 'ZWG'] as const;
export type DiscoveryCurrency = (typeof discoveryCurrencies)[number];
export const availabilityValues = ['online', 'offline', 'paused'] as const;
export type Availability = (typeof availabilityValues)[number];
export const formats = ['video', 'audio', 'chat', 'inPerson'] as const;

export class DiscoveryMoneyDto {
  @ApiProperty() minorUnits!: string;
  @ApiProperty({ enum: discoveryCurrencies }) currency!: DiscoveryCurrency;
}
export class DiscoveryServiceDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: DiscoveryMoneyDto }) fee!: DiscoveryMoneyDto;
}
export class DiscoveryProfileDto {
  @ApiProperty() id!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() bio!: string;
  @ApiProperty() specialtyId!: string;
  @ApiProperty() specialtyLabel!: string;
  @ApiProperty() providerTypeId!: string;
  @ApiProperty({ enum: availabilityValues }) availability!: Availability;
  @ApiProperty({ type: [String] }) languages!: string[];
  @ApiProperty({ enum: formats, isArray: true }) formats!: (typeof formats)[number][];
  @ApiProperty({ type: [DiscoveryServiceDto] }) services!: DiscoveryServiceDto[];
}
export class DiscoveryPageDto {
  @ApiProperty({ type: [DiscoveryProfileDto] }) items!: DiscoveryProfileDto[];
  @ApiProperty({ nullable: true, type: String }) nextCursor!: string | null;
}
export class FilterOptionDto {
  @ApiProperty() value!: string;
  @ApiProperty() label!: string;
}
export class SearchFilterDto {
  @ApiProperty() key!: string;
  @ApiProperty({ enum: ['select', 'moneyRange', 'boolean'] }) kind!:
    'select' | 'moneyRange' | 'boolean';
  @ApiProperty({ type: [FilterOptionDto] }) options!: FilterOptionDto[];
}
export class DiscoveryFiltersDto {
  @ApiProperty({ type: [SearchFilterDto] }) filters!: SearchFilterDto[];
}
export class DiscoverySearchDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) specialty?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) language?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[0-9]{1,15}$/) minFee?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[0-9]{1,15}$/) maxFee?: string;
  @ApiPropertyOptional({ enum: discoveryCurrencies })
  @IsOptional()
  @IsIn(discoveryCurrencies)
  currency?: DiscoveryCurrency;
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  online?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) cursor?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^(?:[1-9]|[1-4][0-9]|50)$/) limit?: string;
}
export class EditDiscoveryServiceDto {
  @ApiProperty() name!: string;
  @ApiProperty({ type: DiscoveryMoneyDto }) fee!: DiscoveryMoneyDto;
}
export class UpdateDiscoveryProfileDto {
  @ApiProperty() @IsString() @MaxLength(120) displayName!: string;
  @ApiProperty() @IsString() @MaxLength(2000) bio!: string;
  @ApiProperty() @IsUUID() specialtyId!: string;
  @ApiProperty({ enum: availabilityValues }) @IsIn(availabilityValues) availability!: Availability;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  languages!: string[];
  @ApiProperty({ enum: formats, isArray: true })
  @IsArray()
  @ArrayMaxSize(4)
  @IsIn(formats, { each: true })
  formats!: (typeof formats)[number][];
  @ApiProperty({ type: [EditDiscoveryServiceDto] })
  @IsArray()
  @ArrayMaxSize(30)
  services!: EditDiscoveryServiceDto[];
}
export class OwnedDiscoveryProfileDto {
  @ApiProperty() id!: string;
  @ApiProperty() providerTypeId!: string;
  @ApiProperty({ type: DiscoveryProfileDto, nullable: true }) profile!: DiscoveryProfileDto | null;
}
export class OwnedDiscoveryProfilesDto {
  @ApiProperty({ type: [OwnedDiscoveryProfileDto] }) items!: OwnedDiscoveryProfileDto[];
}

export class DiscoveryRevealDto {
  @ApiProperty() ok!: boolean;
}
