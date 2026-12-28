import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AnkaufProfileService } from '../../application/ankauf/ankauf-profile.service';
import { AnkaufWatchService } from '../../application/ankauf/ankauf-watch.service';
import type { AnkaufWatchOfferView, AnkaufWatchView } from '../../domain/ankauf/watch';
import type {
  AnkaufResearchResult,
  AnkaufSearchProfile,
  AnkaufSearchSummary,
} from '../../domain/ankauf/ankauf.types';
import type { ActorContext } from '../../domain/actor-context';
import { CurrentActor } from '../auth/actor.decorator';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { AnkaufSearchRequestDto, CreateAnkaufWatchDto, UpdateAnkaufProfileDto } from '../dto/ankauf.dto';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

/** Feature-Plan 2.6 — Ankaufsuche an PLZ und Umkreis des Nutzers. */
@Controller('ankauf')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class AnkaufController {
  constructor(
    private readonly profile: AnkaufProfileService,
    private readonly watches: AnkaufWatchService,
  ) {}

  @Get('profile')
  getProfile(@CurrentActor() actor: ActorContext): Promise<AnkaufSearchProfile> {
    return this.profile.getProfile(actor.userId!);
  }

  @Patch('profile')
  updateProfile(
    @Body() dto: UpdateAnkaufProfileDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<AnkaufSearchProfile> {
    return this.profile.updateProfile(actor.userId!, dto);
  }

  @Get('searches')
  list(@CurrentActor() actor: ActorContext): Promise<AnkaufSearchSummary[]> {
    return this.profile.list(actor.userId!);
  }

  @Get('searches/:id')
  open(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<AnkaufResearchResult> {
    return this.profile.open(actor.userId!, id);
  }

  @Post('search')
  @HttpCode(200)
  search(
    @Body() body: AnkaufSearchRequestDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<AnkaufResearchResult> {
    return this.profile.search(actor.userId!, body.keywords ?? '');
  }

  @Get('watches')
  listWatches(@CurrentActor() actor: ActorContext): Promise<AnkaufWatchView[]> {
    return this.watches.list(actor.userId!);
  }

  @Post('watches')
  createWatch(@Body() body: CreateAnkaufWatchDto, @CurrentActor() actor: ActorContext): Promise<AnkaufWatchView> {
    return this.watches.create(actor.userId!, { ...body, minPriceEur: body.minPriceEur ?? null });
  }

  @Delete('watches/:id')
  async removeWatch(@Param('id', ParseUUIDPipe) id: string, @CurrentActor() actor: ActorContext) {
    await this.watches.remove(actor.userId!, id);
    return { removed: true };
  }

  @Get('watches/:id/offers')
  watchOffers(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<AnkaufWatchOfferView[]> {
    return this.watches.listOffers(actor.userId!, id);
  }
}
