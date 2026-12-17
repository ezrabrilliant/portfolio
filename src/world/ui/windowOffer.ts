/**
 * Window view is for desktops only: a fine pointer that can hover, and a screen of at least 1024×700. The HUD button
 * shows only where this holds, and the `?window` deep link is ignored elsewhere. The defaults read this browser.
 */
export function canOfferWindowView(
  hoverFine = matchMedia("(hover: hover) and (pointer: fine)").matches,
  w = screen.width,
  h = screen.height,
): boolean {
  return hoverFine && w >= 1024 && h >= 700;
}
