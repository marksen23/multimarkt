import { describe, expect, it } from 'vitest';
import type { ItemListEntry } from '../api/types';
import { dueReservations, localDay, reservationLabel, reservationOf } from './reservation';

const entry = (id: string, reservedUntil: string | null, status = 'LISTED') =>
  ({ item: { id, status, reservedFor: reservedUntil && 'Anna', reservedUntil }, listings: [] }) as unknown as ItemListEntry;

describe('reservation', () => {
  it('asks for a decision from the last day on, oldest first', () => {
    const due = dueReservations(
      [
        entry('today', '2027-01-02'),
        entry('later', '2027-01-03'),
        entry('old', '2026-12-30', 'READY'),
        entry('sold', '2026-12-30', 'SOLD'),
        entry('free', null),
      ],
      '2027-01-02',
    );
    expect(due.map(({ item }) => item.id)).toEqual(['old', 'today']);
  });

  it('says where the reservation stands', () => {
    const label = (day: string) => reservationLabel({ reservedFor: 'Anna', reservedUntil: day }, '2027-01-02');
    expect(label('2027-01-05')).toBe('Reserviert für Anna bis 05.01.2027');
    expect(label('2027-01-02')).toBe('Reserviert für Anna, nur noch heute');
    expect(label('2027-01-01')).toBe('Reservierung für Anna ist seit 01.01.2027 abgelaufen');
    expect(reservationOf(entry('sold', '2027-01-05', 'SOLD').item)).toBeNull();
  });

  it('counts local days over the end of the year', () => {
    expect(localDay(3, new Date(2026, 11, 31, 23, 59))).toBe('2027-01-03');
  });
});
