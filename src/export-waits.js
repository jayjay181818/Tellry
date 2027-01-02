// An export's waits at a voice service's limit. Nobody is listening, so when a service says it's had too
// many requests for now, the export waits and asks for the same clip again instead of stopping.
//
// Only a request plainly turned away unmade is sent again (turnedAway in engines.js). Any other
// failure stops the export, as it may have been billed. So does a limit that outlasts every wait.
import { pause, turnedAway } from './engines.js';

/**
 * The waits before each new try, in milliseconds. A limit is usually so many requests or words a
 * minute, so the tries spread over nearly three minutes. A service that asks for longer gets it.
 */
export const EXPORT_WAITS = [5_000, 15_000, 30_000, 60_000, 60_000];

/**
 * Resolves with `ask()`'s clip, asking again after each wait. `ask` checks everything afresh each time
 * (the price, the key, the spending limit), since a wait can outlast any of them. `onWait` is told as
 * each wait starts. `signal` ends a wait at once.
 */
export async function waitOutLimits(ask, { signal, onWait, waits = EXPORT_WAITS } = {}) {
  for (let tries = 0; ; tries++) {
    try {
      return await ask();
    } catch (error) {
      if (!turnedAway(error) || tries >= waits.length) throw error;
      onWait?.();
      await pause(Math.max(waits[tries], error.retryAfter || 0), signal, 'Export');
    }
  }
}
