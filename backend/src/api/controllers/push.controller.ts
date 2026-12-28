import { Body, Controller, Get, HttpCode, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import type { PushResult } from '../../application/push/push-sender';
import { PushService } from '../../application/push/push.service';
import { ActorContext } from '../../domain/actor-context';
import { HumanGateBypassException } from '../../domain/errors/state-transition.errors';
import { CurrentActor } from '../auth/actor.decorator';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { PushEndpointDto, PushSubscribeDto } from '../dto/push.dto';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

/** Mitteilungen aufs Handy: Gerät an- und abmelden, Testmitteilung. */
@Controller('push')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get('key')
  key(@CurrentActor() actor: ActorContext): { publicKey: string } {
    userIdOf(actor);
    return { publicKey: this.push.publicKey() };
  }

  @Post('subscriptions')
  @HttpCode(200)
  async subscribe(@CurrentActor() actor: ActorContext, @Body() dto: PushSubscribeDto): Promise<{ active: true }> {
    await this.push.subscribe(userIdOf(actor), { endpoint: dto.endpoint, p256dh: dto.keys.p256dh, auth: dto.keys.auth });
    return { active: true };
  }

  /** POST statt DELETE: die Geräteadresse gehört in den Body, nicht in die URL. */
  @Post('subscriptions/remove')
  @HttpCode(200)
  async unsubscribe(@CurrentActor() actor: ActorContext, @Body() dto: PushEndpointDto): Promise<{ active: false }> {
    await this.push.unsubscribe(userIdOf(actor), dto.endpoint);
    return { active: false };
  }

  @Post('test')
  @HttpCode(200)
  async test(@CurrentActor() actor: ActorContext, @Body() dto: PushEndpointDto): Promise<{ result: PushResult }> {
    return { result: await this.push.sendTest(userIdOf(actor), dto.endpoint) };
  }
}

function userIdOf(actor: ActorContext): string {
  if (actor.type !== 'USER' || !actor.userId) {
    throw new HumanGateBypassException('Only a USER actor may manage push notifications');
  }
  return actor.userId;
}
