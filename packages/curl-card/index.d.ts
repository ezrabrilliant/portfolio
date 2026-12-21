/** One step of a card: wait `wait` milliseconds, then write `data` to the terminal. */
export interface Frame {
  wait: number;
  data: string;
}

/** A cell of a picture: a palette name, or null, undefined, " " or "." for nothing. */
export type Cell = string | null | undefined;
/** A picture: `height` rows of `width` cells. A row may be a string when every palette name is one character. */
export type Picture = ReadonlyArray<ReadonlyArray<Cell> | string>;

export interface FilmOptions {
  /** Width in pixels (one text column each). */
  width: number;
  /** Height in pixels. Even: two pixel rows make one row of text. */
  height: number;
  /** The colours a picture may use, by name, each an xterm 256-colour index (16 to 255). */
  palette: Readonly<Record<string, number>>;
  /** Blank columns left of the picture. Default 2. */
  indent?: number;
}

/** A word written over the picture: text row and column, and a palette name for its colour. */
export interface Label {
  row: number;
  x: number;
  text: string;
  colour: string;
}

export interface Film {
  /** How many rows of text the picture takes. */
  readonly rows: number;
  /** Shows a picture `wait` ms after the one before; only the rows that changed are sent. */
  draw(picture: Picture, options?: { wait?: number; label?: Label | null }): Film;
  /** Writes lines under the picture: the first after `first` ms, the rest `wait` ms apart. Call it once, last. */
  print(lines: readonly string[], options?: { wait?: number; first?: number }): Film;
  /** The film so far, as frames to send in order. */
  frames(): Frame[];
}

export function film(options: FilmOptions): Film;
/** Bold text, then back to normal weight. */
export function bold(text: string): string;
/** Text in an xterm 256-colour, then back to the terminal's own text colour. */
export function fg(index: number, text: string): string;
/** Whether a User-Agent is curl, Wget, HTTPie or xh. */
export function isTerminal(userAgent: string | null | undefined): boolean;
/** Headers for a card answer: plain text, never stored, varying on the user agent. */
export const HEADERS: Readonly<Record<"content-type" | "cache-control" | "vary" | "x-content-type-options", string>>;
/** The frames as a web stream that waits before each one and stops when the client has gone. */
export function stream(frames: ReadonlyArray<Frame>, options?: { sleep?: (ms: number) => Promise<void> }): ReadableStream<Uint8Array>;
/** The frames one at a time, each after its wait. */
export function play(frames: ReadonlyArray<Frame>, options?: { sleep?: (ms: number) => Promise<void> }): AsyncGenerator<string, void, void>;
