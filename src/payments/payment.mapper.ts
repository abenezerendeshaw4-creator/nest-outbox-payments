import { Payment } from './entities/payment.entity';

export interface PaymentResponse {
  id: string;
  merchantReference: string;
  amountMinor: number;
  currency: string;
  provider: string;
  providerReference: string | null;
  status: string;
  failureReason: string | null;
  checkoutUrl?: string;
  createdAt: string;
}

export function toPaymentResponse(payment: Payment, checkoutUrl?: string): PaymentResponse {
  return {
    id: payment.id,
    merchantReference: payment.merchantReference,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    provider: payment.provider,
    providerReference: payment.providerReference,
    status: payment.status,
    failureReason: payment.failureReason,
    ...(checkoutUrl ? { checkoutUrl } : {}),
    createdAt: new Date(payment.createdAt).toISOString(),
  };
}
