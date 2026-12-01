import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentResponse } from './payment.mapper';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post()
  async create(
    @Body() dto: CreatePaymentDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PaymentResponse> {
    if (!idempotencyKey || idempotencyKey.length > 120) {
      throw new BadRequestException('Idempotency-Key header is required (max 120 chars)');
    }
    const result = await this.payments.create(dto, idempotencyKey);
    res.status(result.status);
    if (result.replayed) res.setHeader('Idempotent-Replayed', 'true');
    return result.body;
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<PaymentResponse> {
    return this.payments.findOne(id);
  }
}
