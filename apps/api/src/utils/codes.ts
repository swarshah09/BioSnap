import type { Model } from 'mongoose';

/** Human-readable sequential code (LST-000123). Unique index + retry makes it safe under concurrency. */
export async function nextCode(model: Model<any>, prefix: string): Promise<string> {
  const n = await model.countDocuments();
  return `${prefix}-${String(n + 1).padStart(6, '0')}`;
}

/** Create a doc with a generated `code`, retrying on a duplicate-code race. */
export async function createWithCode<T>(
  model: Model<any>,
  prefix: string,
  data: Record<string, unknown>,
): Promise<T> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = `${prefix}-${String((await model.countDocuments()) + 1 + attempt).padStart(6, '0')}`;
    try {
      return (await model.create({ ...data, code })) as T;
    } catch (e: any) {
      if (e?.code !== 11000 || !String(e?.message).includes('code')) throw e;
    }
  }
  throw new Error('Could not allocate a unique code');
}
