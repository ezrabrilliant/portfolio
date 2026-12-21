import { useMemo, useState } from "react";
import { playSfx } from "@/world/engine/audio/sfx";
import { runtime } from "@/world/state/runtime";
import { openWorkshopAtLectern, useWorld } from "@/world/state/store";
import { islandTitle } from "@/world/scene/islands/shared/project";
import { scrollToIsland } from "@/world/scene/tour/scrollToIsland";
import { stepTour } from "@/world/scene/tour/tourStep";
import { dockInfo, nextLabel } from "./dockInfo";

/** A page this site serves opens in place; anything else in a new tab. */
const external = (href: string) => /^https?:/.test(href);

/**
 * The tour's dock (interface rebuild, 21 Dec 2026): the one place that says where you are, what this island is and where
 * to go next. A trail of every stop (tap one to fly there), the island's card (its boards' text at a readable size, its
 * links) and the three ways on: back, walk around as Ezra, next. It replaces the old hint line, the bare ‹ › arrows and
 * the Tour / Play switch; a swipe, one wheel gesture and ← → travel too (useTourNav), one island at a time.
 */
export function TourDock({ keys }: { keys: boolean }) {
  const active = useWorld((s) => s.activeIsland);
  const ready = useWorld((s) => s.ready);
  const setMode = useWorld((s) => s.setMode);
  // a desktop reads the boards in the world, so its dock starts as the name, the trail and the buttons; a phone cannot,
  // so its dock starts open
  const [folded, setFolded] = useState(keys);
  const order = runtime.layout.tourOrder;
  const index = Math.max(0, order.indexOf(active));
  const info = useMemo(() => dockInfo(active), [active]);
  const next = nextLabel(order, index);
  const fly = (i: number) => {
    if (i !== index) scrollToIsland(order[i], Math.abs(i - index) === 1 ? "hop" : "map");
  };
  const walk = () => {
    playSfx("toggle");
    setMode("play");
  };
  return (
    <section className={folded ? "dock dock--folded" : "dock"} aria-label="Tour">
      <div className="dock-panel">
        <ol className="trail" aria-label="Stops">
          {order.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                className={i < index ? "trail-stop trail-stop--done" : i === index ? "trail-stop trail-stop--here" : "trail-stop"}
                aria-label={`${islandTitle(id)}, stop ${i + 1} of ${order.length}`}
                aria-current={i === index ? "step" : undefined}
                title={islandTitle(id)}
                onClick={() => fly(i)}
              />
            </li>
          ))}
        </ol>
        {/* keyed by island: the card's text comes in again at each stop */}
        <div className="card" key={active}>
          <header className="card-head">
            <h2 className="card-title">{info.title}</h2>
            {info.year ? <span className="card-year">{info.year}</span> : null}
            <span className="card-count" aria-label={`Stop ${index + 1} of ${order.length}`}>
              {index + 1}/{order.length}
            </span>
            <button type="button" className="card-fold" aria-expanded={!folded} aria-label={folded ? "Show the details" : "Hide the details"} onClick={() => setFolded((f) => !f)}>
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                <path d={folded ? "M2 8l4-4 4 4" : "M2 4l4 4 4-4"} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </header>
          {/* folded: the details are put away, the island's written page stays in reach */}
          {folded && (
            <div className="card-links card-links--folded">
              <a className="card-link" href={info.page.href}>
                {info.page.label}
              </a>
            </div>
          )}
          {!folded && (
            <>
              <p className="card-line">{info.line}</p>
              {info.facts.length > 0 && (
                <ul className="card-facts">
                  {info.facts.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
              {(info.links.length > 0 || info.workshop) && (
                <div className="card-links">
                  {info.workshop && (
                    <button type="button" className="card-link" onClick={openWorkshopAtLectern}>
                      Build something
                    </button>
                  )}
                  {info.links.map((l) => (
                    <a key={l.href} className="card-link" href={l.href} {...(external(l.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                      {l.label}
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        <div className="dock-actions">
          <button type="button" className="vx-btn vx-btn--quiet dock-prev" aria-label="Previous island" disabled={index === 0} onClick={() => stepTour(-1)}>
            <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true">
              <path d="M8 2 4 6l4 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button type="button" className="vx-btn vx-btn--quiet dock-walk" disabled={!ready} title="Walk around as Ezra" onClick={walk}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M8 1.2a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM5 6.4h6a1 1 0 0 1 1 1v3.2h-1.6V15H8.6v-3.6H7.4V15H5.6v-4.4H4V7.4a1 1 0 0 1 1-1z" fill="currentColor" />
            </svg>
            Walk
          </button>
          {next ? (
            <button type="button" className={index === 0 ? "vx-btn dock-next dock-next--first" : "vx-btn dock-next"} onClick={() => stepTour(1)}>
              <span className="dock-next-label">{next}</span>
              <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden="true">
                <path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : (
            <button type="button" className="vx-btn dock-next" onClick={() => scrollToIsland(order[0], "map")}>
              <span className="dock-next-label">Back to the start</span>
            </button>
          )}
        </div>
        {keys ? <p className="dock-keys">Mouse wheel or ← → for the next island</p> : index === 0 ? <p className="dock-keys">Or swipe to travel</p> : null}
      </div>
    </section>
  );
}
