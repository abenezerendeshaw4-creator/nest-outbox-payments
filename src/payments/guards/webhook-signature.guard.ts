import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { RawBodyRequest } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { Request } from 'express';

export const SIGNATURE_HEADER = 'x-webhook-signature';

export function signPayload(rawBody: Buffer | string, secret: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

/** Verifies an HMAC-SHA256 signature of the raw request body. */
@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const secret = process.env.WEBHOOK_SECRET;
    const signature = req.header(SIGNATURE_HEADER);

    if (!secret) throw new UnauthorizedException('Webhook secret is not configured');
    if (!signature || !req.rawBody) throw new UnauthorizedException('Missing webhook signature');

    const expected = Buffer.from(signPayload(req.rawBody, secret), 'hex');
    const received = Buffer.from(signature, 'hex');
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    return true;
  }
}
