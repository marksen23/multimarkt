import { IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../../domain/sales/expense';

export class SaveExpenseDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Das Datum muss die Form JJJJ-MM-TT haben.' })
  spentOn: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Die Ausgabe braucht einen Betrag in Euro.' })
  @Min(0.01, { message: 'Der Betrag muss größer als 0 € sein.' })
  @Max(1_000_000, { message: 'Der Betrag ist zu hoch.' })
  amountEur: number;

  @IsIn(EXPENSE_CATEGORIES, { message: 'Diese Art gibt es nicht.' })
  category: ExpenseCategory;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Die Notiz darf höchstens 500 Zeichen haben.' })
  note?: string | null;
}
