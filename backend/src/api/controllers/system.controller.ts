import { Controller, Get, HttpCode, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BackupService, type BackupStatusView } from '../../application/backup/backup.service';
import { EbaySetupService } from '../../application/ebay/ebay-setup.service';
import { OpsStatusService } from '../../application/ops-status/ops-status.service';
import { type OpsStatusView } from '../../application/ops-status/ops-status.logic';
import { integrationStatus, type IntegrationStatus } from '../../application/system/integration-status';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

/**
 * Sagt der Oberfläche, welche Integrationen wirklich scharf sind,
 * und wie es dem Betrieb geht. Enthält keine Schlüssel.
 */
@Controller('system')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class SystemController {
  constructor(
    private readonly config: ConfigService,
    private readonly ebay: EbaySetupService,
    private readonly backups: BackupService,
    private readonly ops: OpsStatusService,
  ) {}

  @Get('integrations')
  async integrations(): Promise<IntegrationStatus> {
    const sell = await this.ebay.resolve();
    return integrationStatus({
      geminiApiKey: this.config.get<string>('GEMINI_API_KEY'),
      ebayClientId: sell.clientId,
      ebayClientSecret: sell.clientSecret,
      ebayRefreshToken: sell.refreshToken,
      ebayFulfillmentPolicyId: sell.fulfillmentPolicyId,
      ebayPaymentPolicyId: sell.paymentPolicyId,
      ebayReturnPolicyId: sell.returnPolicyId,
      ebayMerchantLocationKey: sell.merchantLocationKey,
      ebayEnvironment: sell.environment,
      s3Bucket: this.config.get<string>('S3_BUCKET'),
    });
  }

  @Get('status')
  status(): Promise<OpsStatusView> {
    return this.ops.status();
  }

  @Get('backup')
  backup(): Promise<BackupStatusView> {
    return this.backups.status();
  }

  @Post('backup')
  @HttpCode(202)
  startBackup(): Promise<{ message: string }> {
    return this.backups.enqueueManual();
  }
}
