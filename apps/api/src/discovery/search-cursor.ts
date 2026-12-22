import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
const keySchema = z.object({
  online: z.union([z.literal(0), z.literal(1)]),
  rank: z.number().int().min(0).max(2147483647),
  id: z.string().uuid(),
});
export type SearchKey = z.infer<typeof keySchema>;
export function encodeCursor(key: SearchKey, query: string): string {
  return Buffer.from(JSON.stringify({ key, query })).toString('base64url');
}
export function decodeCursor(cursor: string, query: string): SearchKey {
  try {
    const parsed = z
      .object({ key: keySchema, query: z.string() })
      .parse(JSON.parse(Buffer.from(cursor, 'base64url').toString()));
    if (parsed.query !== query) throw new Error();
    return parsed.key;
  } catch {
    throw new BadRequestException('Invalid search cursor');
  }
}
