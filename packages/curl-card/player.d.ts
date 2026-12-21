import type { Frame } from "./index.js";

export interface PlayerOptions {
  /** Cells to a row. Default 66. */
  cols?: number;
  /** Pixels of the parent's width left free. Default 24. */
  pad?: number;
  /** The widest a cell may be, in pixels. Default 11. */
  maxCell?: number;
  /** CSS colour of the terminal's background. */
  background?: string;
  /** CSS colour of uncoloured text. */
  text?: string;
  /** CSS font family for the text lines. */
  font?: string;
}

export interface Player {
  /** Plays the card from the start. */
  play(): void;
  /** Shows the finished card at once (for visitors who ask for reduced motion). */
  showAll(): void;
  /** Fits the canvas to its parent again. */
  resize(): void;
}

/** Plays a card on a canvas in a web page. */
export function mount(canvas: HTMLCanvasElement, frames: ReadonlyArray<Frame>, options?: PlayerOptions): Player;
