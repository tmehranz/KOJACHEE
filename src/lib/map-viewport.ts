export type MapResizeScheduler = { schedule: () => void; dispose: () => void };

/**
 * Coalesces rapid layout/viewport notifications into one animation-frame map resize.
 * A disposed scheduler never invokes the map instance again.
 */
export function createMapResizeScheduler(
  resize: () => void,
  requestFrame: (callback: FrameRequestCallback) => number,
  cancelFrame: (handle: number) => void,
): MapResizeScheduler {
  let frame: number | null = null;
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
