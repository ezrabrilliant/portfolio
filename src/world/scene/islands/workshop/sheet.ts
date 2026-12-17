import type { View } from "./flow";

// Where the Workshop panel sits on a touch screen (WorkshopPanel.tsx renders it, world.css places it): tucked down to its
// title and status line while a Play visitor walks, and lifted over an on-screen keyboard while they type.

/** What decides whether the panel is tucked. */
export interface SheetFacts {
  /** The visitor is in Play (not the tour). */
  play: boolean;
  /** Touch controls are on the screen (MobileControls: a coarse pointer). */
  touch: boolean;
  view: View;
  /**
   * The words field has the focus, as far as the panel knows: an on-screen keyboard is up, or about to be. It can outlive
   * the field (WebKit fires no blur for a focused field that is removed), so it counts only in a view that shows the field.
   */
  typing: boolean;
  /** The visitor tapped the tucked panel open (and has not started a build since). */
  opened: boolean;
}

/** The views with the words field on screen to type in (WorkshopPanel's form; while asking it is there but read-only). */
const WORDS_SHOWN: ReadonlySet<View> = new Set<View>(["idle", "declined", "failed"]);

/**
 * Whether the panel is tucked down to its title and status line, sitting above the stick and Jump (spec §3: with the panel
 * open and the input not focused, a Play visitor can walk around the model). Only in Play with touch controls: elsewhere
 * keys or the mouse walk Ezra and nothing of the panel is in the way. It opens up while the visitor types (in a view that
 * shows the field) or after they tap it, and tucks again while a build is on its way, so they can watch it come and walk
 * around it.
 */
export function sheetTucked(f: SheetFacts): boolean {
  if (!f.play || !f.touch) return false;
  if (f.view === "asking" || f.view === "improving" || f.view === "assembling") return true;
  return !(f.typing && WORDS_SHOWN.has(f.view)) && !f.opened;
}

/**
 * What the Show / Hide button leaves (`tucked`: what the panel is as it is pressed). Show opens it; Hide tucks it in
 * every view, so it also drops the field's focus: blurring the field may fire no blur to clear it (WebKit, or a field
 * already gone), and a stale focus must not hold the panel open over the stick.
 */
export function sheetToggled(tucked: boolean): Pick<SheetFacts, "opened" | "typing"> {
  return { opened: tucked, typing: false };
}

/** Less than this between the window and the visible area is a browser bar settling, not a keyboard. */
const KEYBOARD_MIN = 80;

/**
 * How far an on-screen keyboard covers the bottom of the window (CSS px), from window.innerHeight and the visual viewport
 * (the part of the page the visitor sees): what lies below the visible area. The panel, fixed to the window's bottom, is
 * lifted by it so the words field stays in view while typing. 0 with no keyboard, or with no visualViewport to ask.
 */
export function keyboardInset(innerHeight: number, viewport: { height: number; offsetTop: number } | null): number {
  if (!viewport) return 0;
  const under = Math.round(innerHeight - viewport.height - viewport.offsetTop);
  return under >= KEYBOARD_MIN ? under : 0;
}
