/**
 * Repeats a live-data task while the tab is visible. It never overlaps itself,
 * runs again as soon as a hidden tab returns, and backs off after HTTP 429.
 * At 30–100 visits a day, short polling keeps pages current without a push server.
 */
export function createLivePoll(task, { intervalMs = 10_000, backoffMs = 60_000 } = {}) {
  let timer;
  let running = false;
  let active = false;

  async function run() {
    window.clearTimeout(timer);
    if (!active || document.hidden || running) return;
    running = true;
    let delay = intervalMs;
    try {
      await task();
    } catch (error) {
      if (error?.status === 429) delay = backoffMs;
    } finally {
      running = false;
      if (active && !document.hidden) timer = window.setTimeout(run, delay);
    }
  }

  function onVisibilityChange() {
    if (document.hidden) window.clearTimeout(timer);
    else void run();
  }

  return {
    start({ immediate = false } = {}) {
      if (active) return;
      active = true;
      document.addEventListener("visibilitychange", onVisibilityChange);
      if (immediate) void run();
      else timer = window.setTimeout(run, intervalMs);
    },
    stop() {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    },
  };
}
