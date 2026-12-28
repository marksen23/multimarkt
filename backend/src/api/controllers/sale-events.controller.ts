import { Body, Controller, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { ReportSaleDto } from '../dto/sale-events.dto';
import { ReportSaleOutcome, SaleIngestionService } from '../../application/sale-conflict/sale-ingestion.service';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

/**
 * Doc 04 §11: `POST /sale-events` — "(Internal API) Legt eine Behauptung
 * (Evidence) an." Die App selbst nutzt die Route nicht: Webhooks rufen
 * `SaleIngestionService` direkt auf. Sie bleibt für Vertragstreue zu Doc 04
 * und zum Prüfen von Hand, verlangt aber wie alle anderen ein Token. Der
 * Prozess ist öffentlich erreichbar, ein geschlossenes Netz gibt es nicht.
 */
@Controller('sale-events')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class SaleEventsController {
  constructor(private readonly saleIngestion: SaleIngestionService) {}

  @Post()
  async report(@Body() dto: ReportSaleDto): Promise<{ outcome: ReportSaleOutcome }> {
    const outcome = await this.saleIngestion.reportSale(dto);
    return { outcome };
  }
}
