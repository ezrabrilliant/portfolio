/**
 * The big, visible tilt and shake effects (feature #21, redone 21 Dec 2026). Pure numbers and timelines only; the
 * scene pieces are in Effects.tsx. Seconds and blocks throughout.
 */

/**
 * The phone's side tilt as a look: `dn` is −1 morning, 0 today's light, +1 night, and the diorama swing follows it.
 * `jolt` is the camera's extra shudder (blocks) this frame, set by a shake effect. Tilt.tsx and Effects.tsx share it.
 */
export const look = { dn: 0, jolt: 0 };

/** Side tilt (degrees from level): nothing inside `deadDeg`, full morning or night at `fullDeg`; `rate` is the follow speed (1/s). */
export const LOOK = { deadDeg: 5, fullDeg: 20, rate: 2.5 } as const;

/** −1 to 1 for a side tilt in degrees (+: the right edge down, toward night). */
export function lookTarget(rollDeg: number): number {
  const a = Math.abs(rollDeg);
  if (a <= LOOK.deadDeg) return 0;
  return Math.sign(rollDeg) * Math.min(1, (a - LOOK.deadDeg) / (LOOK.fullDeg - LOOK.deadDeg));
}

/** The diorama: how far the camera swings round what it looks at, in radians at full tilt. Play swings half as far. */
export const VIEW = { yaw: 0.38, pitch: 0.22, roll: 0.16, play: 0.5 } as const;

/** What a shake does, in turn: a snow globe, then the island cracks, then it breaks apart and rebuilds. */
export type ShakeKind = "snow" | "crack" | "burst";
export const SHAKE_ORDER: readonly ShakeKind[] = ["snow", "crack", "burst"];

/** The snow globe (petals and glitter, so they show against white clouds): how long they live, when they start to fade, and how many (low tier: `countLow`). */
export const SNOW = { life: 6.5, fadeFrom: 4.2, count: 1400, countLow: 700 } as const;

/** The crack: it opens to `gap` blocks either side in `open`, holds until `hold`, and closes over `close`. */
export const CRACK = { open: 0.22, hold: 1.8, close: 0.7, gap: 1.8, jolt: 0.45 } as const;

/** How wide the crack is (blocks each side) `t` seconds after it starts. */
export function crackGap(t: number): number {
  if (t <= 0) return 0;
  if (t < CRACK.open) {
    const k = 1 - t / CRACK.open;
    return CRACK.gap * (1 - k * k);
  }
  if (t < CRACK.hold) return CRACK.gap;
  const k = (t - CRACK.hold) / CRACK.close;
  if (k >= 1) return 0;
  return CRACK.gap * (1 - k * k * (3 - 2 * k));
}

/** The break-apart: blocks fly out over `out`, hang for `hang`, and fly back over `back`. */
export const BURST = { out: 0.6, hang: 1.5, back: 1.7 } as const;

/** How far apart the island is (0 whole, 1 apart) `t` seconds after it bursts. */
export function burstAmount(t: number): number {
  if (t <= 0) return 0;
  if (t < BURST.out) {
    const k = 1 - t / BURST.out;
    return 1 - k * k * k;
  }
  t -= BURST.out;
  if (t < BURST.hang) return 1 + 0.07 * Math.sin((t / BURST.hang) * Math.PI);
  t -= BURST.hang;
  if (t >= BURST.back) return 0;
  const k = t / BURST.back;
  return 1 - k * k * (3 - 2 * k);
}

/** How long each effect runs. */
export const FX_TIME: Record<ShakeKind, number> = {
  snow: SNOW.life,
  crack: CRACK.hold + CRACK.close,
  burst: BURST.out + BURST.hang + BURST.back,
};
