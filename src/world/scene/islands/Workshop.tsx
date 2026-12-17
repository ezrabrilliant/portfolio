import { useEffect, useMemo, useSyncExternalStore } from "react";
import * as THREE from "three";
import { glows } from "@/world/scene/daylight";
import type { IslandPlacement } from "@/world/engine/gen/layout";
import { Interactable } from "@/world/scene/Interactable";
import { WorldText } from "@/world/scene/WorldText";
import { useWorld } from "@/world/state/store";
import { WORKSHOP } from "./layouts";
import { MapBoard } from "./shared/MapBoard";
import { PropBlocks } from "./shared/PropBlocks";
import { islandFrame, worldTuple } from "./shared/local";
import { LANTERN_Y } from "./plaza/blocks";
import { LECTERN, benchBlocks, chalkboardBlocks, plinthBlocks, workshopPropBlocks } from "./workshop/blocks";
import { BuildModel } from "./workshop/BuildModel";
import { loadMine } from "./workshop/mine";
import { chalkWords, modelState, stand, subscribeModel } from "./workshop/model";

// the plaza's lantern: it glows, so it can't share the props' plain material
const LANTERN_GEO = new THREE.BoxGeometry(0.28, 0.28, 0.28);
const LANTERN_MAT = glows(new THREE.MeshStandardMaterial({ color: "#f1dfb0", emissive: "#f3d58e", emissiveIntensity: 0.6, roughness: 0.6 }));
/** In front of the slate (its face 0.08 before the board's plane), as the plaza sign's lettering. */
const TEXT_Z = 0.05 + 0.031;
/**
 * A visitor's words on the slate: at most `size` (SAY ANYTHING's), and smaller when the longest word would not fit `width`
 * (a pixel-font capital is ~0.6 of the size wide, M and W 0.78, so `em` errs wide); longer lines wrap at spaces.
 */
const CHALK = { size: 0.36, width: WORKSHOP.board.w - 0.3, em: 0.65 } as const;
const chalkSize = (words: string) => Math.min(CHALK.size, CHALK.width / (CHALK.em * Math.max(...words.split(" ").map((w) => w.length))));
/** The words for the slate, or null for its own lines (a string, so React re-renders only when it changes). */
const chalkNow = () => chalkWords(modelState());

/** The lectern opens the build panel (WorkshopPanel). */
const openPanel = () => useWorld.getState().setWorkshopOpen(true);

/**
 * The Workshop (feature 23 spec §1): the tour's last stop, where a visitor's words are built on the stone plinth. The
 * chalkboard behind it to the left says what to do, the lectern in front of it is what a visitor activates, a workbench
 * with loose blocks and a lantern dress it; no gold block hides here. The model itself stands on the plinth from
 * WORKSHOP_MODEL_ORIGIN (BuildModel), and while one is thinking, coming or standing the board shows its words. The
 * lectern opens the build panel (WorkshopPanel).
 */
export function WorkshopIsland({ placement }: { placement: IslandPlacement }) {
  const blocks = useMemo(() => [...plinthBlocks(), ...chalkboardBlocks(), ...benchBlocks(), ...workshopPropBlocks()], []);
  const words = useSyncExternalStore(subscribeModel, chalkNow);
  // after a reload the plinth shows the visitor's newest object, standing, with no fly-in (spec, Claude's call 8); here
  // rather than in the panel, so it stands there whether or not the panel is ever opened
  useEffect(() => {
    if (modelState().phase !== "empty") return;
    const newest = loadMine()[0];
    if (newest) stand(newest.recipe, "mine", newest.words);
  }, []);
  const { board, lectern, lamp } = WORKSHOP;
  return (
    <>
      <group position={islandFrame(placement)}>
        <PropBlocks blocks={blocks} seed={909} />
        <mesh geometry={LANTERN_GEO} material={LANTERN_MAT} position={[lamp.x, LANTERN_Y, lamp.z]} />
        <group position={[board.x, 0, board.z]} rotation={[0, board.ry, 0]}>
          {words === null ? (
            <>
              <WorldText text="SAY ANYTHING" position={[0, board.y + 0.22, TEXT_Z]} size={0.36} color="#f4f3ef" font="pixel" />
              <WorldText text="it appears on the plinth" position={[0, board.y - 0.3, TEXT_Z]} size={0.17} color="#cfd3cc" font="ui" />
            </>
          ) : (
            <WorldText text={words} position={[0, board.y, TEXT_Z]} size={chalkSize(words)} maxWidth={CHALK.width} color="#f4f3ef" font="pixel" />
          )}
        </group>
        <BuildModel />
      </group>
      <Interactable
        id="workshop-lectern"
        island={placement.id}
        label="Build something"
        position={worldTuple(placement, lectern.x, LECTERN.top / 2, lectern.z)}
        size={[LECTERN.w + 0.2, LECTERN.top + 0.1, 0.8]}
        radius={2.5}
        onActivate={openPanel}
      />
      <MapBoard placement={placement} at={WORKSHOP.map} />
    </>
  );
}
