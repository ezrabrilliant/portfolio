import { config, worldCopy, worldProjects } from "@/config/portfolio";
import { WEB_PLAZA_ID, WORKSHOP_ID } from "@/world/engine/gen/layout";
import { islandTitle } from "@/world/scene/islands/shared/project";

/** A link on the dock's card: where it goes, in the visitor's words. */
export interface DockLink { label: string; href: string }

/**
 * What the dock (TourDock) says about an island: the text of the boards standing on it, at a size a phone can read.
 * `facts` are short figures or tools shown as chips; `links` leave the world; `workshop` offers the build panel.
 * `page` is the island's written page on this site (also the last of `links`): the dock shows it even when folded,
 * because a folded dock hides the other links and a desktop's dock starts folded.
 */
export interface DockInfo {
  title: string;
  year?: number;
  line: string;
  facts: readonly string[];
  links: readonly DockLink[];
  page: DockLink;
  workshop?: boolean;
}

/** Where a project's written page is (pages/site.ts builds one for every project in the world). */
export const workPage = (id: string): string => `/work/${id}/`;
/** The build notes: how the odd parts of the site were made. */
export const NOTES_PAGE = "/notes/";
/** The list of every project's written page. */
export const WORK_PAGE = "/work/";

/** A project link's label: what happens when it is pressed. */
export function linkLabel(key: string, href: string): string {
  if (key === "roblox") return "Play on Roblox";
  if (key === "discord") return "Add to Discord";
  if (href.startsWith("/")) return "Try the demo";
  try {
    const host = new URL(href).hostname.replace(/^www\./, "");
    return host === "github.com" ? "Get it on GitHub" : `Open ${host}`;
  } catch {
    return "Open";
  }
}

export function dockInfo(id: string): DockInfo {
  if (id === "hero") {
    const page = { label: "Build notes", href: NOTES_PAGE };
    return {
      title: worldCopy.heroName,
      line: `${worldCopy.heroLine} Based in ${worldCopy.location}.`,
      facts: [],
      links: [
        { label: "Résumé", href: config.personal.resume },
        { label: "GitHub", href: config.social.github },
        { label: "LinkedIn", href: config.social.linkedin },
        { label: "Email", href: `mailto:${config.personal.email}` },
        page,
      ],
      page,
    };
  }
  if (id === WEB_PLAZA_ID) {
    const minis = worldProjects.filter((p) => p.tier === "mini");
    const page = { label: "Read about the work", href: WORK_PAGE };
    return {
      title: worldCopy.webDistrict,
      line: "Smaller builds for real clients, one short hop apart.",
      facts: minis.map((p) => p.title),
      links: [page],
      page,
    };
  }
  if (id === WORKSHOP_ID) {
    const page = { label: "How it was made", href: `${NOTES_PAGE}workshop-ai/` };
    return {
      title: worldCopy.workshop,
      line: "Type a thing. The world builds it out of blocks while you watch.",
      facts: [],
      links: [page],
      page,
      workshop: true,
    };
  }
  const p = worldProjects.find((x) => x.id === id);
  const page = { label: "Read about it", href: p ? workPage(p.id) : WORK_PAGE };
  if (!p) return { title: islandTitle(id), line: "", facts: [], links: [page], page };
  return {
    title: p.title,
    year: p.year,
    line: p.line,
    facts: [...(p.stats ?? []), ...p.tags],
    links: [
      ...Object.entries(p.links ?? {})
        .filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")
        .map(([key, href]) => ({ label: linkLabel(key, href), href })),
      // last, after the ways out to the project itself: its written page on this site
      page,
    ],
    page,
  };
}

/** The Next button's words at stop `index` of `n`: where it takes you. */
export function nextLabel(order: readonly string[], index: number): string | null {
  const next = order[index + 1];
  if (next === undefined) return null;
  return index === 0 ? "Start the tour" : `Next: ${islandTitle(next)}`;
}
