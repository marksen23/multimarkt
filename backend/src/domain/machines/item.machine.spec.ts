import { createActor } from 'xstate';
import { itemMachine } from './item.machine';

const user = { type: 'USER' as const };
const system = { type: 'SYSTEM' as const };
const webhook = { type: 'WEBHOOK' as const };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function transition(fromState: string, event: any) {
  const resolved = itemMachine.resolveState({ value: fromState, context: {} });
  const actor = createActor(itemMachine, { snapshot: resolved });
  actor.start();
  actor.send(event);
  const value = actor.getSnapshot().value;
  actor.stop();
  return value;
}

describe('itemMachine', () => {
  it('walks the full happy path NEW -> ... -> ARCHIVED', () => {
    expect(transition('NEW', { type: 'UPLOAD_PHOTO', actor: system })).toBe('ANALYZING');
    expect(transition('ANALYZING', { type: 'AI_ANALYSIS_COMPLETE', actor: system })).toBe(
      'REVIEW_REQUIRED',
    );
    expect(transition('REVIEW_REQUIRED', { type: 'CONFIRM_TRUTH', actor: user })).toBe('READY');
    expect(transition('READY', { type: 'START_LISTING', actor: user })).toBe('LISTED');
    expect(transition('LISTED', { type: 'SALE_CONFIRMED_SINGLE', actor: system })).toBe('SOLD');
    expect(transition('SOLD', { type: 'ARCHIVE', actor: system })).toBe('ARCHIVED');
  });

  it('returns a sold item to inventory only for the user', () => {
    expect(transition('SOLD', { type: 'RETURN_TO_INVENTORY', actor: user })).toBe('READY');
    expect(transition('SOLD', { type: 'RETURN_TO_INVENTORY', actor: system })).toBe('SOLD');
    expect(transition('LISTED', { type: 'RETURN_TO_INVENTORY', actor: user })).toBe('LISTED');
  });

  it('rejects state-jumping (e.g. REVIEW_REQUIRED -> BUNDLED directly)', () => {
    expect(transition('REVIEW_REQUIRED', { type: 'ASSIGN_TO_BUNDLE', actor: user })).toBe(
      'REVIEW_REQUIRED',
    );
  });

  it('rejects DRAFT-style skip: READY -> SOLD directly', () => {
    expect(transition('READY', { type: 'SALE_CONFIRMED_SINGLE', actor: user })).toBe('READY');
  });

  it('blocks CONFIRM_TRUTH for a non-USER actor (human-gate guard)', () => {
    expect(transition('REVIEW_REQUIRED', { type: 'CONFIRM_TRUTH', actor: system })).toBe(
      'REVIEW_REQUIRED',
    );
    expect(transition('REVIEW_REQUIRED', { type: 'CONFIRM_TRUTH', actor: webhook })).toBe(
      'REVIEW_REQUIRED',
    );
  });

  it('never lets SALE_CONFLICT -> SOLD happen for a non-USER actor (Invariante I2)', () => {
    expect(transition('SALE_CONFLICT', { type: 'RESOLVE_CONFLICT_SOLD', actor: webhook })).toBe(
      'SALE_CONFLICT',
    );
    expect(transition('SALE_CONFLICT', { type: 'RESOLVE_CONFLICT_SOLD', actor: system })).toBe(
      'SALE_CONFLICT',
    );
    expect(transition('SALE_CONFLICT', { type: 'RESOLVE_CONFLICT_SOLD', actor: user })).toBe(
      'SOLD',
    );
  });

  it('allows LISTED -> SALE_CONFLICT for any actor (deterministic, no gate)', () => {
    expect(transition('LISTED', { type: 'SALE_CONFLICT_DETECTED', actor: webhook })).toBe(
      'SALE_CONFLICT',
    );
  });

  it('locks BUNDLED as terminal within the item machine (no outgoing events)', () => {
    expect(transition('BUNDLED', { type: 'START_LISTING', actor: user })).toBe('BUNDLED');
  });

  it('allows discarding a mistaken/duplicate item before it is listed', () => {
    expect(transition('NEW', { type: 'DISCARD', actor: user })).toBe('CANCELLED');
    expect(transition('ANALYZING', { type: 'DISCARD', actor: user })).toBe('CANCELLED');
    expect(transition('REVIEW_REQUIRED', { type: 'DISCARD', actor: user })).toBe('CANCELLED');
    expect(transition('READY', { type: 'DISCARD', actor: user })).toBe('CANCELLED');
  });

  it('restores a cancelled item for a new review, or to the start without an analysis', () => {
    expect(transition('CANCELLED', { type: 'RESTORE', actor: user, analyzed: true })).toBe('REVIEW_REQUIRED');
    expect(transition('CANCELLED', { type: 'RESTORE', actor: user, analyzed: false })).toBe('NEW');
    expect(transition('CANCELLED', { type: 'RESTORE', actor: system, analyzed: true })).toBe('CANCELLED');
    expect(transition('SOLD', { type: 'RESTORE', actor: user, analyzed: true })).toBe('SOLD');
  });

  it('blocks DISCARD for a non-USER actor (human-gate guard)', () => {
    expect(transition('READY', { type: 'DISCARD', actor: system })).toBe('READY');
  });

  it('does not allow DISCARD once an item is LISTED (must go through conflict/sale resolution instead)', () => {
    expect(transition('LISTED', { type: 'DISCARD', actor: user })).toBe('LISTED');
  });

  it('lets a bundle sale/cancellation cascade into BUNDLED items regardless of actor (system-driven cascade)', () => {
    expect(transition('BUNDLED', { type: 'BUNDLE_SOLD', actor: system })).toBe('SOLD');
    expect(transition('BUNDLED', { type: 'BUNDLE_CANCELLED', actor: user })).toBe('CANCELLED');
  });

  it('returns a BUNDLED item to READY when its bundle is dissolved, and only from BUNDLED', () => {
    expect(transition('BUNDLED', { type: 'BUNDLE_DISSOLVED', actor: user })).toBe('READY');
    expect(transition('LISTED', { type: 'BUNDLE_DISSOLVED', actor: user })).toBe('LISTED');
    expect(transition('SOLD', { type: 'BUNDLE_DISSOLVED', actor: user })).toBe('SOLD');
  });

  it('lets only the user take a single item out of a bundle', () => {
    expect(transition('BUNDLED', { type: 'REMOVE_FROM_BUNDLE', actor: user })).toBe('READY');
    expect(transition('BUNDLED', { type: 'REMOVE_FROM_BUNDLE', actor: system })).toBe('BUNDLED');
    expect(transition('LISTED', { type: 'REMOVE_FROM_BUNDLE', actor: user })).toBe('LISTED');
  });

  it('rejects BUNDLE_SOLD/BUNDLE_CANCELLED from any state other than BUNDLED', () => {
    expect(transition('READY', { type: 'BUNDLE_SOLD', actor: system })).toBe('READY');
    expect(transition('LISTED', { type: 'BUNDLE_CANCELLED', actor: system })).toBe('LISTED');
  });
});
