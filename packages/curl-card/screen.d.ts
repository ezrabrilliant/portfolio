import type { Frame } from "./index.js";

/** One cell of the screen: its character and its colours as xterm indexes, or null for the terminal's own. */
export interface ScreenCell {
  ch: string;
  fg: number | null;
  bg: number | null;
  bold: boolean;
}

export interface Screen {
  /** The rows written so far; a row may have gaps where nothing was written. */
  rows: Array<Array<ScreenCell | undefined>>;
  /** The rows changed since this set was last cleared. */
  dirty: Set<number>;
  /** Writes a frame's text. */
  feed(text: string): void;
}

/** An xterm 256-colour index (16 to 255) as a CSS colour. */
export function colour(index: number): string;
export function makeScreen(): Screen;
/** The screen after every frame has been written. */
export function finalScreen(frames: ReadonlyArray<Frame>): Screen;
