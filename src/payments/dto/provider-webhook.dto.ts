import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaymentStatus } from '../payment-status';

export class ProviderWebhookDto {
  /** Provider's unique id for this notification — used for de-duplication. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  eventId: string;

  @IsString()
  @IsNotEmpty()
  providerReference: string;

  @IsIn([PaymentStatus.SUCCEEDED, PaymentStatus.FAILED])
  status: PaymentStatus.SUCCEEDED | PaymentStatus.FAILED;

  @IsOptional()
  @IsString()
  failureReason?: string;
}
