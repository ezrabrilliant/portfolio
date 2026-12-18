/** Every string Window view shows, in one place. */
export const COPY = {
  title: "Window view",
  leadDrag: "Drag this window around your screen.",
  leadShrink: "Make this window smaller, then drag it around your screen.",
  /** Shown instead of an invitation to drag while the browser does not say where the window is. */
  leadFixed: "Your browser doesn't share where this window is, so the whole archipelago fits inside it.",
  countOne: "Only this window",
  screen: "Your screen",
  openSecond: "Open a second window",
  back: "Back to the tour",
  close: "Close this window",
  blocked: "Your browser blocked the new window. Allow pop-ups for this site, then try again.",
  squeezed: "There was no room beside this window, so the new one is on the right half of your screen. Line the two up side by side.",
  zoom: "If the windows don't line up, set the page zoom to 100%.",
  markerOther: "Ezra is in your other window",
  marker: "Ezra",
} as const;

/** How many windows are open, counting this one. */
export function countLine(n: number): string {
  return n <= 1 ? COPY.countOne : `${n} windows, one world`;
}

/** The panel's lead line: an invitation to drag, unless the window cannot be dragged anywhere or its place is unknown. */
export function leadLine(v: { posKnown: boolean; fills: boolean }): string {
  if (!v.posKnown) return COPY.leadFixed;
  return v.fills ? COPY.leadShrink : COPY.leadDrag;
}
