export function createMapResizeScheduler(resize, requestFrame, cancelFrame) {
  let frame = null;
  let disposed = false;

  const schedule = () => {
    if (disposed || frame !== null) return;
    frame = requestFrame(() => {
      frame = null;
      if (!disposed) resize();
    });
  };

  const dispose = () => {
    disposed = true;
    if (frame !== null) {
      cancelFrame(frame);
      frame = null;
    }
  };

  return { schedule, dispose };
}
