import { describe, expect, it } from 'vitest';
import { LOCK_AFTER_MS, shouldLock } from '../src/lock';

describe('shouldLock', () => {
  it('never locks when the lock is off', () => {
    expect(shouldLock(false, null, 0)).toBe(false);
    expect(shouldLock(false, 0, 10 * LOCK_AFTER_MS)).toBe(false);
  });
  it('locks on a cold start', () => {
    expect(shouldLock(true, null, 1000)).toBe(true);
  });
  it('does not lock after a short trip to another app', () => {
    expect(shouldLock(true, 1000, 1000 + LOCK_AFTER_MS - 1)).toBe(false);
  });
  it('locks after a minute away', () => {
    expect(shouldLock(true, 1000, 1000 + LOCK_AFTER_MS)).toBe(true);
  });
});
