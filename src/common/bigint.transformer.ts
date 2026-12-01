import { ValueTransformer } from 'typeorm';

/** Postgres returns bigint as string; amounts here are minor units well within Number.MAX_SAFE_INTEGER. */
export const bigintTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value === null || value === undefined ? value : Number(value)),
};
