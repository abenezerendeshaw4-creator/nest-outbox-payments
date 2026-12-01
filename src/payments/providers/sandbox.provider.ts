import { PaymentProvider } from './payment-provider';

/** Local stand-in provider for development and tests. */
export class SandboxProvider implements PaymentProvider {
  readonly name = 'sandbox';

  createReference(paymentId: string): string {
    return `sbx_${paymentId.replace(/-/g, '')}`;
  }

  checkoutUrl(reference: string): string {
    return `https://sandbox.example.com/checkout/${reference}`;
  }
}
