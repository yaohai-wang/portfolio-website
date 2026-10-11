// A single optional idle channel. Suspending always restores the open-eye art;
// timers never survive a panel, reduced-motion change, hidden tab, or disposal.
export function createBlinkController({ setTimer, clearTimer, random = Math.random, onChange }) {
  let active = false, disposed = false, timer = null;
  const clear = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };
  const after = (delay, callback) => {
    timer = setTimer(() => {
      timer = null;
      if (active && !disposed) callback();
    }, delay);
  };
  function schedule() {
    after(3600 + Math.max(0, Math.min(1, random())) * 2600, () => {
      onChange(true, 45);
      // Closing takes 45ms; the eyelids rest closed for another 65ms.
      after(110, () => {
        onChange(false, 85);
        after(85, schedule);
      });
    });
  }
  function setActive(value) {
    if (disposed) return;
    const next = !!value;
    if (next === active) return;
    active = next;
    clear();
    if (active) schedule();
    else onChange(false, 0);
  }
  return {
    setActive,
    dispose() {
      if (disposed) return;
      active = false;
      disposed = true;
      clear();
      onChange(false, 0);
    },
  };
}
