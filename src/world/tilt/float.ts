import type { Vec3 } from "@/world/engine/types";
import type { Ball } from "@/world/scene/ball/ball";

/** How high (blocks) a floated ball rises from where it was. */
export const LIFT_H = 3;

/**
 * One ball's float: `free` (physics owns it), `up` (carried above where it was) or `down` (coming home). `from` is the
 * start of the current leg and `peak` the highest `lift` reached, so a return can scale to wherever it turned.
 */
export interface BallLift { phase: "free" | "up" | "down"; from: Vec3; peak: number }

/** A ball that is not floating. */
export function createBallLift(): BallLift {
  return { phase: "free", from: { x: 0, y: 0, z: 0 }, peak: 0 };
}

/**
 * Moves a ball with the tilt signal's `lift` (0 to 1) and `lifting`: up by `LIFT_H * lift` from where it was, and when
 * the phone is upright again back along a straight line onto `home`, where it is let go. It follows `lift` exactly,
 * so turning round half way has no jump, and it takes the ball wherever it is (in the air, even falling off the
 * island), so a held ball is always brought home. While carried, `held` is set and its velocity is zero, which
 * keeps physics and kicks away from it. Allocates nothing.
 */
export function stepBallLift(st: BallLift, ball: Ball, home: Vec3, lift: number, lifting: boolean): void {
  if (st.phase === "free") {
    if (!(lifting && lift > 0)) return;
    st.from.x = ball.pos.x;
    st.from.y = ball.pos.y;
    st.from.z = ball.pos.z;
    ball.held = true;
    ball.vel.x = ball.vel.y = ball.vel.z = 0;
    st.phase = "up";
  }
  if (st.phase === "up") {
    if (lifting) {
      ball.pos.x = st.from.x;
      ball.pos.y = st.from.y + LIFT_H * lift;
      ball.pos.z = st.from.z;
      st.peak = lift;
      return;
    }
    // the phone is upright: turn round from wherever it is, keeping how high it got
    st.from.x = ball.pos.x;
    st.from.y = ball.pos.y;
    st.from.z = ball.pos.z;
    st.phase = "down";
  }
  // down
  if (lifting) { // turned over again before it got home: carry on up from the base this height is measured from
    st.from.x = ball.pos.x;
    st.from.y = ball.pos.y - LIFT_H * lift;
    st.from.z = ball.pos.z;
    st.phase = "up";
    stepBallLift(st, ball, home, lift, lifting);
    return;
  }
  if (lift <= 0 || st.peak <= 0) {
    ball.pos.x = home.x;
    ball.pos.y = home.y;
    ball.pos.z = home.z;
    ball.vel.x = ball.vel.y = ball.vel.z = 0;
    ball.held = false;
    ball.onGround = false; // physics settles it again
    st.phase = "free";
    return;
  }
  const f = Math.min(1, lift / st.peak);
  ball.pos.x = home.x + (st.from.x - home.x) * f;
  ball.pos.y = home.y + (st.from.y - home.y) * f;
  ball.pos.z = home.z + (st.from.z - home.z) * f;
}

/**
 * When tilt stops (the scene unmounts): every held ball goes to its home, still, and is let go, as `stepBallLift`'s own
 * landing does. A free ball is left where it is.
 */
export function releaseBalls(balls: ReadonlyArray<{ ball: Ball; home: Vec3 }>): void {
  for (const { ball, home } of balls) {
    if (!ball.held) continue;
    ball.pos.x = home.x;
    ball.pos.y = home.y;
    ball.pos.z = home.z;
    ball.vel.x = ball.vel.y = ball.vel.z = 0;
    ball.held = false;
    ball.onGround = false; // physics settles it again
  }
}
