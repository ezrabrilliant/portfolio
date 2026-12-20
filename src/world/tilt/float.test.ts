import { describe, expect, it } from "vitest";
import { createBall } from "@/world/scene/ball/ball";
import { createBallLift, LIFT_H, releaseBalls, stepBallLift } from "./float";

const home = { x: 0, y: 1.25, z: 0 };
const N = 20;
const dist = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Lifts a ball from (1, 1.25, 1) all the way up. */
function raised(at = { x: 1, y: 1.25, z: 1 }) {
  const ball = createBall(at), st = createBallLift();
  for (let i = 1; i <= N; i++) stepBallLift(st, ball, home, i / N, true);
  return { ball, st };
}

describe("a ball's float", () => {
  it("floats the ball up from where it was", () => {
    const ball = createBall({ x: 1, y: 1.25, z: 1 }), st = createBallLift();
    ball.vel.y = -3; // it was moving
    for (let i = 1; i <= N; i++) {
      stepBallLift(st, ball, home, i / N, true);
      expect(ball.held).toBe(true);
      expect(ball.vel).toEqual({ x: 0, y: 0, z: 0 });
    }
    expect(ball.pos).toEqual({ x: 1, y: 1.25 + LIFT_H, z: 1 });
    expect(st.phase).toBe("up");
  });

  it("brings it down onto its home and lets go", () => {
    const { ball, st } = raised();
    const from = { ...ball.pos };
    let last = { ...ball.pos };
    for (let i = N - 1; i >= 0; i--) {
      stepBallLift(st, ball, home, i / N, false);
      expect(dist(ball.pos, last)).toBeLessThanOrEqual(dist(from, home) / N + 1e-9);
      last = { ...ball.pos };
    }
    expect(ball.pos).toEqual(home);
    expect(ball.vel).toEqual({ x: 0, y: 0, z: 0 });
    expect(ball.held).toBe(false);
    expect(ball.onGround).toBe(false); // so physics settles it again
    expect(st.phase).toBe("free");
  });

  it("turns round mid-way without a jump", () => {
    const { ball, st } = raised();
    let last = { ...ball.pos };
    const move = (lift: number, lifting: boolean) => {
      stepBallLift(st, ball, home, lift, lifting);
      expect(dist(ball.pos, last)).toBeLessThanOrEqual(0.2);
      last = { ...ball.pos };
    };
    for (let i = N - 1; i >= N / 2; i--) move(i / N, false); // down to lift 0.5
    const turn = { ...ball.pos };
    const liftAtTurn = (N / 2 + 1) / N; // the first rising step is the one that fixes the base: its position minus 3 * that lift
    for (let i = N / 2 + 1; i <= N; i++) move(i / N, true);
    // it rises from that base, so it ends 3 above it
    expect(ball.pos.y).toBeCloseTo(turn.y - LIFT_H * liftAtTurn + LIFT_H, 9);
    expect(st.from.y).toBeCloseTo(turn.y - LIFT_H * liftAtTurn, 9);
    expect(ball.pos.x).toBeCloseTo(turn.x, 9);
    expect(ball.held).toBe(true);
    expect(st.phase).toBe("up");
  });

  it("can turn round more than once", () => {
    const { ball, st } = raised();
    for (let cycle = 0; cycle < 3; cycle++) {
      for (let i = N - 1; i >= 8; i--) stepBallLift(st, ball, home, i / N, false);
      for (let i = 9; i <= N; i++) stepBallLift(st, ball, home, i / N, true);
      expect(Number.isFinite(ball.pos.y)).toBe(true);
      expect(ball.held).toBe(true);
    }
    for (let i = N - 1; i >= 0; i--) stepBallLift(st, ball, home, i / N, false);
    expect(ball.pos).toEqual(home);
    expect(ball.held).toBe(false);
  });

  it("leaves a free ball alone", () => {
    const ball = createBall({ x: 1, y: 1.25, z: 1 }), st = createBallLift();
    ball.vel.x = 2;
    const pos = { ...ball.pos }, vel = { ...ball.vel };
    for (let i = 0; i < 30; i++) stepBallLift(st, ball, home, 0, false);
    expect(ball.pos).toEqual(pos);
    expect(ball.vel).toEqual(vel);
    expect(ball.held).toBe(false);
    expect(st.phase).toBe("free");
  });

  it("does not take a ball while there is no lift yet", () => {
    const ball = createBall({ x: 1, y: 1.25, z: 1 }), st = createBallLift();
    stepBallLift(st, ball, home, 0, true); // lifting has begun but lift has not
    expect(ball.held).toBe(false);
    expect(st.phase).toBe("free");
  });

  it("catches a ball that is falling off the island", () => {
    const ball = createBall({ x: 4, y: home.y - 20, z: 4 }), st = createBallLift();
    ball.vel.y = -15;
    for (let i = 1; i <= N; i++) stepBallLift(st, ball, home, i / N, true);
    expect(ball.held).toBe(true);
    expect(ball.vel.y).toBe(0);
    for (let i = N - 1; i >= 0; i--) stepBallLift(st, ball, home, i / N, false);
    expect(ball.pos).toEqual(home);
    expect(ball.held).toBe(false);
    expect(ball.vel).toEqual({ x: 0, y: 0, z: 0 });
  });

  it("is home even if lift is already down when lifting ends", () => {
    const ball = createBall({ x: 1, y: 1.25, z: 1 }), st = createBallLift();
    stepBallLift(st, ball, home, 0.01, true);
    stepBallLift(st, ball, home, 0, false); // the float was over before it got anywhere
    expect(ball.pos).toEqual(home);
    expect(ball.held).toBe(false);
    expect(st.phase).toBe("free");
  });
});

describe("letting the balls go when tilt stops", () => {
  it("puts a held ball home, still and free, and leaves a free ball alone", () => {
    const { ball: up } = raised(); // floating: held, 3 blocks up
    const free = createBall({ x: 4, y: 1.25, z: -2 });
    free.vel.x = 2;
    free.onGround = true;
    const freeHome = { x: 5, y: 1.25, z: 5 };
    releaseBalls([{ ball: up, home }, { ball: free, home: freeHome }]);
    expect(up.pos).toEqual(home);
    expect(up.vel).toEqual({ x: 0, y: 0, z: 0 });
    expect(up.held).toBe(false);
    expect(up.onGround).toBe(false); // physics settles it again
    expect(free.pos).toEqual({ x: 4, y: 1.25, z: -2 });
    expect(free.vel.x).toBe(2);
    expect(free.onGround).toBe(true);
  });
});
