import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { SalesArchiveService } from '../../application/sales/sales-archive.service';
import { SalesOverview, SalesOverviewService } from '../../application/sales/sales-overview.service';
import { SaleRecordView, SaleRefundService } from '../../application/sales/sale-refund.service';
import { HandoverResult, HandoverService } from '../../application/sales/handover.service';
import { ActorContext } from '../../domain/actor-context';
import { HumanGateBypassException } from '../../domain/errors/state-transition.errors';
import { CurrentActor } from '../auth/actor.decorator';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { UpdateHandoverDto } from '../dto/handover.dto';
import { RecordSaleRefundDto, UpdateSaleCostsDto } from '../dto/sale-refund.dto';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

/** Verkäufe & Gewinn: Kennzahlen, Kanäle, DAC7-Zähler, CSV und Unterlagen als ZIP. */
@Controller('sales')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class SalesController {
  constructor(
    private readonly salesOverview: SalesOverviewService,
    private readonly salesArchive: SalesArchiveService,
    private readonly refunds: SaleRefundService,
    private readonly handover: HandoverService,
  ) {}

  @Get()
  async overview(
    @CurrentActor() actor: ActorContext,
    @Query('period') period?: string,
  ): Promise<SalesOverview> {
    return this.salesOverview.overview(actor.userId!, period);
  }

  @Get('csv')
  async csv(
    @CurrentActor() actor: ActorContext,
    @Query('period') period: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.salesOverview.csv(actor.userId!, period);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    return new StreamableFile(Buffer.from(file.body, 'utf8'));
  }

  /** Verkäufe und Ausgaben als CSV, dazu alle Belege des Zeitraums. */
  @Get('archive')
  async archive(
    @CurrentActor() actor: ActorContext,
    @Query('period') period: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const archive = await this.salesArchive.archive(actor.userId!, period);
    res.setHeader('Cache-Control', 'private, no-store');
    const file = new StreamableFile(archive.content, {
      type: 'application/zip',
      disposition: `attachment; filename="${archive.filename}"`,
    });
    // Nest beendet die Antwort sonst sauber, und ein halbes ZIP sähe fertig aus.
    file.setErrorHandler(() => res.destroy());
    return file;
  }

  /** Offener Verkauf eines Artikels, inklusive Erstattungen. */
  @Get('for-item/:itemId')
  async forItem(
    @CurrentActor() actor: ActorContext,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<SaleRecordView | null> {
    return this.refunds.forItem(actor.userId!, itemId);
  }

  /** Verschickt, übergeben oder wieder offen. Gilt bei einem Bundle für alle Artikel darin. */
  @Patch('for-item/:itemId/handover')
  async updateHandover(
    @CurrentActor() actor: ActorContext,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateHandoverDto,
  ): Promise<HandoverResult> {
    return this.handover.update(actor.userId!, itemId, dto);
  }

  /** Echte Gebühr und echte Versandkosten. Markiert beide Beträge als echt. */
  @Patch(':saleId/costs')
  async updateCosts(
    @CurrentActor() actor: ActorContext,
    @Param('saleId', ParseUUIDPipe) saleId: string,
    @Body() dto: UpdateSaleCostsDto,
  ): Promise<SaleRecordView> {
    this.assertUser(actor);
    return this.refunds.updateCosts(actor.userId!, saleId, dto);
  }

  /**
   * Volle Retoure oder Teilerstattung.
   * Volle Retoure mit restock legt den Artikel zurück auf READY.
   */
  @Post(':saleId/refunds')
  async recordRefund(
    @CurrentActor() actor: ActorContext,
    @Param('saleId', ParseUUIDPipe) saleId: string,
    @Body() dto: RecordSaleRefundDto,
  ): Promise<SaleRecordView> {
    this.assertUser(actor);
    return this.refunds.recordRefund(actor.userId!, saleId, dto, actor);
  }

  private assertUser(actor: ActorContext): void {
    if (actor.type !== 'USER') {
      throw new HumanGateBypassException('Only a USER actor may change a recorded sale');
    }
  }
}
