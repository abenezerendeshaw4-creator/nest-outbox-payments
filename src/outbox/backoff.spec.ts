import { backoffMs } from './backoff';

describe('backoffMs', () => {
  it('doubles with each attempt', () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([1000, 2000, 4000, 8000]);
  });

  it('is capped at five minutes', () => {
    expect(backoffMs(30)).toBe(5 * 60_000);
  });
});
