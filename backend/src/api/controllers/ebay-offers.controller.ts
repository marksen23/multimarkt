import { Controller, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { EbayOfferSyncService } from '../../application/ebay-offers/ebay-offer-sync.service';
import type { ActorContext } from '../../domain/actor-context';
import { HumanGateBypassException } from '../../domain/errors/state-transition.errors';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { CurrentActor } from '../auth/actor.decorator';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

@Controller('system/ebay/offers')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class EbayOffersController {
  constructor(private readonly offers: EbayOfferSyncService) {}

  @Post('sync')
  sync(@CurrentActor() actor: ActorContext) {
    if (actor.type !== 'USER') {
      throw new HumanGateBypassException('Nur du kannst die Angebote abgleichen.');
    }
    return this.offers.run();
  }
}
