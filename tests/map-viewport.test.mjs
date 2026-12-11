import test from "node:test";
import assert from "node:assert/strict";
import { createMapResizeScheduler } from "../src/lib/map-viewport.js";

test("map viewport resize notifications are coalesced into one animation frame", () => {
  const callbacks = new Map();
  let nextId = 0;
  let resizeCount = 0;
  const scheduler = createMapResizeScheduler(
    () => { resizeCount += 1; },
    callback => { const id = ++nextId; callbacks.set(id, callback); return id; },
    id => callbacks.delete(id),
  );

  scheduler.schedule();
  scheduler.schedule();
  scheduler.schedule();
  assert.equal(callbacks.size, 1);
  assert.equal(resizeCount, 0);
  callbacks.get(1)(0);
  assert.equal(resizeCount, 1);
  scheduler.schedule();
  callbacks.get(2)(0);
  assert.equal(resizeCount, 2);
});

test("disposing a map viewport scheduler cancels pending work and blocks future work", () => {
  const callbacks = new Map();
  const cancelled = [];
  let resizeCount = 0;
  const scheduler = createMapResizeScheduler(
    () => { resizeCount += 1; },
    callback => { callbacks.set(7, callback); return 7; },
    id => { cancelled.push(id); callbacks.delete(id); },
  );

  scheduler.schedule();
  scheduler.dispose();
  scheduler.schedule();
  assert.deepEqual(cancelled, [7]);
  assert.equal(callbacks.size, 0);
  assert.equal(resizeCount, 0);
});
