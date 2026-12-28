import {
  Body,
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ExpenseService } from '../../application/sales/expense.service';
import { ActorContext } from '../../domain/actor-context';
import type { ExpenseView } from '../../domain/sales/expense';
import { CurrentActor } from '../auth/actor.decorator';
import { ActorContextGuard } from '../auth/actor-context.guard';
import { SaveExpenseDto } from '../dto/expense.dto';
import { ResponseEnvelopeInterceptor } from '../interceptors/response-envelope.interceptor';

/** Ausgaben ohne Artikelbezug. Die Liste je Zeitraum liefert `GET /sales`. */
@Controller('expenses')
@UseGuards(ActorContextGuard)
@UseInterceptors(ResponseEnvelopeInterceptor)
export class ExpensesController {
  constructor(private readonly expenses: ExpenseService) {}

  @Post()
  create(@CurrentActor() actor: ActorContext, @Body() dto: SaveExpenseDto): Promise<ExpenseView> {
    return this.expenses.create(actor.userId!, dto);
  }

  @Patch(':id')
  update(
    @CurrentActor() actor: ActorContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveExpenseDto,
  ): Promise<ExpenseView> {
    return this.expenses.update(actor.userId!, id, dto);
  }

  @Delete(':id')
  async remove(@CurrentActor() actor: ActorContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.expenses.remove(actor.userId!, id);
    return { removed: true };
  }
}
