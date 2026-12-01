import { canTransition, PaymentStatus } from './payment-status';

describe('canTransition', () => {
  it.each([
    [PaymentStatus.PENDING, PaymentStatus.SUCCEEDED, true],
    [PaymentStatus.PENDING, PaymentStatus.FAILED, true],
    [PaymentStatus.SUCCEEDED, PaymentStatus.FAILED, false],
    [PaymentStatus.FAILED, PaymentStatus.SUCCEEDED, false],
    [PaymentStatus.SUCCEEDED, PaymentStatus.PENDING, false],
  ])('%s -> %s is %s', (from, to, expected) => {
    expect(canTransition(from, to)).toBe(expected);
  });
});
