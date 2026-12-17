/** The part of R3F's root state the switch touches (RootState fits it). */
export interface LoopRoot {
  clock: { elapsedTime: number };
  frameloop: "always" | "demand" | "never";
  setFrameloop(frameloop: "always" | "demand" | "never"): void;
}

/**
 * Switches R3F's frame loop and keeps its clock. R3F 9's setFrameloop puts `clock.elapsedTime` back to 0 on every call,
 * and the world keeps clock times (the cap toss, the build model, the critters) and runs the tour's daylight from that
 * clock: a reset would hide the cap until the clock caught up and jump the light. A switch to the loop already running
 * does nothing, so leaving Window view with the page shown does not touch the loop at all. While the loop is "never"
 * (the page hidden) the clock stands still, and it goes on from there.
 */
export function switchFrameloop(root: LoopRoot, frameloop: "always" | "never"): void {
  if (root.frameloop === frameloop) return;
  const elapsed = root.clock.elapsedTime;
  root.setFrameloop(frameloop);
  root.clock.elapsedTime = elapsed;
}
