// The example card: a sun rising over two hills, then three lines of text. 32 x 20 pixels, so ten rows of text.
// Every palette name is one character, so each row of the picture can be a plain string.
import { bold, fg, film } from "../index.js";

const W = 32, H = 20;
const palette = { s: 117, h: 153, o: 215, y: 222, g: 71, d: 65 };

/** The picture with the sun's middle at row `sunY`. */
function scene(sunY) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = "";
    for (let x = 0; x < W; x++) {
      const hill = 14 + Math.round(2 * Math.sin(x / 4));
      const fromSun = (x - 16) ** 2 + (y - sunY) ** 2;
      if (y >= hill) row += y === hill ? "g" : "d";
      else if (fromSun <= 12) row += "y";
      else if (fromSun <= 20) row += "o";
      else row += y > 10 ? "h" : "s";
    }
    rows.push(row);
  }
  return rows;
}

export function sunrise() {
  const card = film({ width: W, height: H, palette });
  for (let sunY = 17; sunY >= 6; sunY--) card.draw(scene(sunY), { wait: 110 });
  card.draw(scene(6), { wait: 300, label: { row: 1, x: 2, text: "good morning", colour: "d" } });
  card.print(["", "  " + bold("Your name") + fg(245, "  somewhere on Earth"), "  " + fg(245, "web  ") + "https://example.com", ""], { first: 400, wait: 80 });
  return card.frames();
}
