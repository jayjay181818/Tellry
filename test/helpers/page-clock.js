import { setImmediate } from 'node:timers/promises';

// jsdom implements window timeouts and intervals with Node timeouts. Let the page's
// promises and mutation observers run before advancing, and between chains of timers.
export function pageClock(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  return async (ms) => {
    await setImmediate();
    while (ms > 0) {
      const step = Math.min(ms, 10);
      t.mock.timers.tick(step);
      ms -= step;
      await setImmediate();
    }
  };
}
