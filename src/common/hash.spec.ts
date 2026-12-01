import { sha256Hex, stableStringify } from './hash';

describe('stableStringify', () => {
  it('produces the same string regardless of key order', () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: 3 } })).toBe(
      stableStringify({ a: { c: 3, d: 2 }, b: 1 }),
    );
  });

  it('drops undefined properties like JSON.stringify does', () => {
    expect(stableStringify({ a: 1, b: undefined })).toBe('{"a":1}');
  });

  it('keeps array order significant', () => {
    expect(stableStringify([1, 2])).not.toBe(stableStringify([2, 1]));
  });
});

describe('sha256Hex', () => {
  it('returns a 64-char hex digest', () => {
    expect(sha256Hex('abc')).toMatch(/^[a-f0-9]{64}$/);
  });
});
