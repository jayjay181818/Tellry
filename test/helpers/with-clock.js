// Runs the promise returned by `start` to completion with mocked timers, moving the clock forward a second at a time.
export async function withClock(t, start) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let settled = false;
  const promise = start().finally(() => { settled = true; });
  promise.catch(() => {});
  try {
    for (let i = 0; i < 1000 && !settled; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      t.mock.timers.tick(1000);
    }
    return await promise;
  } finally {
    t.mock.timers.reset();
  }
}
