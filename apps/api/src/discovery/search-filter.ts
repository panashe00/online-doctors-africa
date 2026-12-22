import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { SearchFilterDto } from './discovery.dto';

export type FilterInput = Record<string, string | undefined>;
export type FilterOptions = { specialties: { id: string; label: string }[]; languages: string[] };
export abstract class SearchFilter {
  abstract schema: z.ZodRawShape;
  abstract config(options: FilterOptions): SearchFilterDto;
  abstract condition(input: FilterInput): Prisma.Sql;
}
@Injectable()
export class SpecialtyFilter extends SearchFilter {
  schema = { specialty: z.string().uuid().optional() };
  config(options: FilterOptions): SearchFilterDto {
    return {
      key: 'specialty',
      kind: 'select',
      options: options.specialties.map((s) => ({ value: s.id, label: s.label })),
    };
  }
  condition(input: FilterInput) {
    return input.specialty
      ? Prisma.sql`p."specialtyId" = ${input.specialty}::uuid`
      : Prisma.sql`TRUE`;
  }
}
@Injectable()
export class LanguageFilter extends SearchFilter {
  schema = {
    language: z
      .string()
      .regex(/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/)
      .optional(),
  };
  config(options: FilterOptions): SearchFilterDto {
    return {
      key: 'language',
      kind: 'select',
      options: options.languages.map((l) => ({ value: l, label: l })),
    };
  }
  condition(input: FilterInput) {
    return input.language
      ? Prisma.sql`EXISTS (SELECT 1 FROM provider_languages l WHERE l."profileId" = p."profileId" AND l.language = ${input.language})`
      : Prisma.sql`TRUE`;
  }
}
@Injectable()
export class FeeFilter extends SearchFilter {
  schema = {
    minFee: z
      .string()
      .regex(/^[0-9]{1,15}$/)
      .optional(),
    maxFee: z
      .string()
      .regex(/^[0-9]{1,15}$/)
      .optional(),
    currency: z.enum(['USD', 'ZWG']).optional(),
  };
  config(): SearchFilterDto {
    return {
      key: 'fee',
      kind: 'moneyRange',
      options: ['USD', 'ZWG'].map((c) => ({ value: c, label: c })),
    };
  }
  condition(input: FilterInput) {
    if ((input.minFee || input.maxFee) && !input.currency)
      throw new BadRequestException('Currency is required for fee ranges');
    if (input.minFee && input.maxFee && BigInt(input.minFee) > BigInt(input.maxFee))
      throw new BadRequestException('Invalid fee range');
    if (!input.currency) return Prisma.sql`TRUE`;
    return Prisma.sql`EXISTS (SELECT 1 FROM provider_services s WHERE s."profileId" = p."profileId"
      AND s.currency = ${input.currency}::"LedgerCurrency"
      AND s."minorUnits" >= ${BigInt(input.minFee ?? '0')}
      AND s."minorUnits" <= ${BigInt(input.maxFee ?? '999999999999999')})`;
  }
}
@Injectable()
export class OnlineFilter extends SearchFilter {
  schema = { online: z.enum(['true', 'false']).optional() };
  config(): SearchFilterDto {
    return { key: 'online', kind: 'boolean', options: [] };
  }
  condition(input: FilterInput) {
    return input.online === 'true'
      ? Prisma.sql`p.availability = 'online'::"DiscoveryAvailability"`
      : Prisma.sql`TRUE`;
  }
}
