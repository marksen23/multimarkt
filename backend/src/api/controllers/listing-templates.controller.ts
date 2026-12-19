import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ListingTemplateService } from '../../application/listing/listing-template.service';
import { ActorContext } from '../../domain/actor-context';
import { ListingTemplateEntity } from '../../infrastructure/database/entities';
import { CurrentActor } from '../auth/actor.decorator';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { UpsertListingTemplateDto } from '../dto/listing-template.dto';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

@Controller('listing-templates')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class ListingTemplatesController {
  constructor(private readonly templates: ListingTemplateService) {}

  @Get()
  list(@CurrentActor() actor: ActorContext): Promise<ListingTemplateEntity[]> {
    return this.templates.list(actor.userId!);
  }

  @Post()
  create(
    @CurrentActor() actor: ActorContext,
    @Body() dto: UpsertListingTemplateDto,
  ): Promise<ListingTemplateEntity> {
    return this.templates.create(actor.userId!, dto);
  }

  @Get(':id')
  get(
    @CurrentActor() actor: ActorContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ListingTemplateEntity> {
    return this.templates.get(actor.userId!, id);
  }

  @Patch(':id')
  update(
    @CurrentActor() actor: ActorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertListingTemplateDto,
  ): Promise<ListingTemplateEntity> {
    return this.templates.update(actor.userId!, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentActor() actor: ActorContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ id: string }> {
    return this.templates.remove(actor.userId!, id);
  }
}
