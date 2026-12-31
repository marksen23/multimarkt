import { isReserved, reservationDateError } from './reservation';

// In Berlin schon der 1. Januar.
const now = new Date('2026-12-31T23:30:00.000Z');

describe('reservation', () => {
  it('holds through the last day in Berlin', () => {
    expect(isReserved('2027-01-01', now)).toBe(true);
    expect(isReserved('2026-12-31', now)).toBe(false);
    expect(isReserved(null, now)).toBe(false);
  });

  it('accepts today up to 90 days ahead', () => {
    expect(reservationDateError('2027-01-01', now)).toBeNull();
    expect(reservationDateError('2027-04-01', now)).toBeNull();
    expect(reservationDateError('2027-04-02', now)).toMatch(/90 Tage/);
    expect(reservationDateError('2026-12-31', now)).toMatch(/Vergangenheit/);
    expect(reservationDateError('2027-02-30', now)).toMatch(/gültiger Tag/);
  });
});
