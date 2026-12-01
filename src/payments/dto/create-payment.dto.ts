import { IsInt, IsNotEmpty, IsPositive, IsString, Matches, MaxLength } from 'class-validator';

export class CreatePaymentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  merchantReference: string;

  /** Amount in minor units (e.g. santim / cents) to avoid floating-point money. */
  @IsInt()
  @IsPositive()
  amountMinor: number;

  @Matches(/^[A-Z]{3}$/, { message: 'currency must be an ISO-4217 code, e.g. ETB' })
  currency: string;

  @IsString()
  @IsNotEmpty()
  provider: string;
}
