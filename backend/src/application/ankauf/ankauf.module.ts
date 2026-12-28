import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ANKAUF_SEARCH_PROVIDER } from '../../domain/ankauf/ankauf-search-provider.interface';
import type { AnkaufSearchProvider } from '../../domain/ankauf/ankauf-search-provider.interface';
import { WATCH_SEARCH_PROVIDER } from '../../domain/ankauf/watch';
import { EbayWatchSearchProvider } from '../../infrastructure/ankauf/ebay-watch-search.provider';
import { MockAnkaufSearchProvider } from '../../infrastructure/ankauf/mock-ankauf-search.provider';
import { RealAnkaufGeminiProvider } from '../../infrastructure/ankauf/real-ankauf-gemini.provider';
import { AnkaufWatchEntity, AnkaufWatchOfferEntity } from '../../infrastructure/database/entities';
import { ANKAUF_WATCH_QUEUE } from '../../infrastructure/queue/queue-names';
import { PriceTriangulationModule } from '../pricing/price-triangulation.module';
import { AnkaufProfileService } from './ankauf-profile.service';
import { AnkaufResearchService } from './ankauf-research.service';
import { AnkaufWatchScheduler } from './ankauf-watch.scheduler';
import { AnkaufWatchService } from './ankauf-watch.service';

const GEMINI_PLACEHOLDER_KEY = 'unused-mock-provider-active';

@Module({
  imports: [
    ConfigModule,
    PriceTriangulationModule,
    TypeOrmModule.forFeature([AnkaufWatchEntity, AnkaufWatchOfferEntity]),
    BullModule.registerQueue({ name: ANKAUF_WATCH_QUEUE }),
  ],
  providers: [
    AnkaufResearchService,
    AnkaufProfileService,
    AnkaufWatchService,
    AnkaufWatchScheduler,
    {
      provide: WATCH_SEARCH_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new EbayWatchSearchProvider(config),
    },
    {
      provide: ANKAUF_SEARCH_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): AnkaufSearchProvider => {
        const key = config.get<string>('GEMINI_API_KEY');
        return key && key !== GEMINI_PLACEHOLDER_KEY
          ? new RealAnkaufGeminiProvider(config)
          : new MockAnkaufSearchProvider();
      },
    },
  ],
  exports: [AnkaufResearchService, AnkaufProfileService, AnkaufWatchService],
})
export class AnkaufModule {}
