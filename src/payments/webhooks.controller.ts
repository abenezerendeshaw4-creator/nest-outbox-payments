import { Body, Controller, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ProviderWebhookDto } from './dto/provider-webhook.dto';
import { WebhookSignatureGuard } from './guards/webhook-signature.guard';
import { WebhookOutcome, WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  /** Always 200 for duplicates/ignored events so providers stop retrying. */
  @Post(':provider')
  @HttpCode(200)
  @UseGuards(WebhookSignatureGuard)
  handle(
    @Param('provider') provider: string,
    @Body() dto: ProviderWebhookDto,
  ): Promise<WebhookOutcome> {
    return this.webhooks.handle(provider, dto);
  }
}
