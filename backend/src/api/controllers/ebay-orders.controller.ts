import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { EbayOrderSyncService } from '../../application/ebay-orders/ebay-order-sync.service';
import { EbayShipmentService } from '../../application/ebay-orders/ebay-shipment.service';
import type { ActorContext } from '../../domain/actor-context';
import { HumanGateBypassException } from '../../domain/errors/state-transition.errors';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { CurrentActor } from '../auth/actor.decorator';
import { ConfirmDetectedSaleDto } from '../dto/detected-sale.dto';
import { ReportEbayShipmentDto } from '../dto/ebay-shipment.dto';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

@Controller('system/ebay/orders')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class EbayOrdersController {
  constructor(
    private readonly orders: EbayOrderSyncService,
    private readonly shipments: EbayShipmentService,
  ) {}

  @Get()
  list() {
    return this.orders.listOpen();
  }

  @Post('sync')
  sync(@CurrentActor() actor: ActorContext) {
    this.requireUser(actor);
    return this.orders.run({ force: true });
  }

  @Get('for-item/:itemId/shipment')
  shipment(@CurrentActor() actor: ActorContext, @Param('itemId', ParseUUIDPipe) itemId: string) {
    this.requireUser(actor);
    return this.shipments.forItem(actor.userId!, itemId);
  }

  @Post('for-item/:itemId/shipment')
  reportShipment(
    @CurrentActor() actor: ActorContext,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: ReportEbayShipmentDto,
  ) {
    this.requireUser(actor);
    return this.shipments.report(actor.userId!, itemId, dto.carrier);
  }

  @Post(':id/confirm')
  confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmDetectedSaleDto,
    @CurrentActor() actor: ActorContext,
  ) {
    this.requireUser(actor);
    return this.orders.confirm(id, dto);
  }

  @Post(':id/dismiss')
  dismiss(@Param('id', ParseUUIDPipe) id: string, @CurrentActor() actor: ActorContext) {
    this.requireUser(actor);
    return this.orders.dismiss(id);
  }

  private requireUser(actor: ActorContext): void {
    if (actor.type !== 'USER') {
      throw new HumanGateBypassException('Nur du kannst einen erkannten Verkauf bestätigen.');
    }
  }
}
