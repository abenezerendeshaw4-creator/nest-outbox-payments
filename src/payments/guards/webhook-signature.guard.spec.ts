import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { signPayload, WebhookSignatureGuard } from './webhook-signature.guard';

function contextFor(rawBody: Buffer | undefined, signature?: string): ExecutionContext {
  const req = {
    rawBody,
    header: (name: string) => (name === 'x-webhook-signature' ? signature : undefined),
  };
  return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
}

describe('WebhookSignatureGuard', () => {
  const guard = new WebhookSignatureGuard();
  const body = Buffer.from('{"eventId":"evt_1"}');

  beforeEach(() => {
    process.env.WEBHOOK_SECRET = 'test-secret';
  });

  it('accepts a valid signature', () => {
    expect(guard.canActivate(contextFor(body, signPayload(body, 'test-secret')))).toBe(true);
  });

  it('rejects a signature made with another secret', () => {
    expect(() => guard.canActivate(contextFor(body, signPayload(body, 'other')))).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a missing signature', () => {
    expect(() => guard.canActivate(contextFor(body))).toThrow(UnauthorizedException);
  });

  it('rejects malformed signatures without throwing a crypto error', () => {
    expect(() => guard.canActivate(contextFor(body, 'abc'))).toThrow(UnauthorizedException);
  });
});
