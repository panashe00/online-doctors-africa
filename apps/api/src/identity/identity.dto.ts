import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

export enum AuthIntent {
  signup = 'signup',
  signin = 'signin',
}

export class RequestOtpDto {
  @ApiProperty({ type: String, description: 'Email address or international phone number' })
  @IsString()
  identifier!: string;

  @ApiProperty({ enum: AuthIntent, enumName: 'AuthIntent' })
  @IsEnum(AuthIntent)
  intent!: AuthIntent;
}

export class ChallengeDto {
  @ApiProperty({ type: String })
  challengeId!: string;
}

export class VerifyOtpDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  challengeId!: string;

  @ApiProperty({ type: String })
  @Matches(/^\d{6}$/)
  code!: string;
}

export class ContextDto {
  @ApiProperty({ enum: Role, enumName: 'Role' })
  role!: Role;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  entityId!: string | null;
}

export class SwitchContextDto {
  @ApiProperty({ enum: Role, enumName: 'Role' })
  @IsEnum(Role)
  role!: Role;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  entityId?: string | null;
}

export class SessionDto {
  @ApiProperty({ type: String })
  userId!: string;

  @ApiProperty({ type: ContextDto })
  activeContext!: ContextDto;

  @ApiProperty({ type: [ContextDto] })
  contexts!: ContextDto[];
}
