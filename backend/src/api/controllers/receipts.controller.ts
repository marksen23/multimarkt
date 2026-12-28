import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { ReceiptService, ReceiptView } from '../../application/sales/receipt.service';
import { ActorContext } from '../../domain/actor-context';
import { CurrentActor } from '../auth/actor.decorator';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { ReceiptOwnerDto } from '../dto/receipt.dto';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

const MAX_RECEIPT_BYTES = 15 * 1024 * 1024;

/** Belege zu Ausgaben und Einkäufen. Es gibt keine öffentliche Adresse dafür. */
@Controller('receipts')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class ReceiptsController {
  constructor(private readonly receipts: ReceiptService) {}

  @Get()
  list(@CurrentActor() actor: ActorContext, @Query() owner: ReceiptOwnerDto): Promise<ReceiptView[]> {
    return this.receipts.list(actor.userId!, owner);
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_RECEIPT_BYTES } }))
  add(
    @CurrentActor() actor: ActorContext,
    @Body() owner: ReceiptOwnerDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ReceiptView> {
    if (!file) throw new BadRequestException('Die Datei fehlt.');
    return this.receipts.add(actor.userId!, owner, file);
  }

  @Get(':id/file')
  async file(
    @CurrentActor() actor: ActorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const receipt = await this.receipts.file(actor.userId!, id);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(receipt.content, { type: receipt.mimeType, disposition: 'attachment' });
  }

  @Delete(':id')
  async remove(@CurrentActor() actor: ActorContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.receipts.remove(actor.userId!, id);
    return { removed: true };
  }
}
