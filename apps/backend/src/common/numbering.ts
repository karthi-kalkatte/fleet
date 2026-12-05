import { ConflictException } from '@nestjs/common';

/**
 * Creates a record with a human-friendly sequential number such as
 * `INV-2026-0007`. The sequence is derived from the latest existing number and
 * the unique index on the column guards against concurrent duplicates, so we
 * simply retry when we lose the race.
 */
export async function createWithNumber<T>(
  prefix: string,
  getLast: (likePrefix: string) => Promise<string | null>,
  create: (number: string) => Promise<T>,
): Promise<T> {
  const year = new Date().getFullYear();
  const likePrefix = `${prefix}-${year}-`;

  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await getLast(likePrefix);
    const next = last ? Number(last.slice(likePrefix.length)) + 1 : 1;
    const number = `${likePrefix}${String(next + attempt).padStart(4, '0')}`;
    try {
      return await create(number);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== 'P2002') throw error;
    }
  }
  throw new ConflictException('Could not allocate a document number, try again');
}

export function money(value: unknown): number {
  return Math.round(Number(value ?? 0) * 100) / 100;
}
