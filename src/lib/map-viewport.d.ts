export type MapResizeScheduler = { schedule: () => void; dispose: () => void };
export declare function createMapResizeScheduler(
  resize: () => void,
  requestFrame: (callback: FrameRequestCallback) => number,
  cancelFrame: (handle: number) => void,
): MapResizeScheduler;
