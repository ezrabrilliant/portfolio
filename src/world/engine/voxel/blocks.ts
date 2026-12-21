export type BlockName = "grass" | "earth" | "stone" | "plank" | "wood" | "roof" | "leaf" | "crate"
  | "orange" | "blue" | "white" | "iron" | "barrier";
export type BlockId = number;

export interface BlockDef { id: BlockId; name: BlockName; colors: string[]; solid: boolean; visible: boolean }

// Natural palette, richer since the 21 Dec 2026 mood pass (the muted sketch palette read as washed out on phones). Order defines ids: never reorder, only append.
const DEFS: Array<Omit<BlockDef, "id">> = [
  { name: "grass", colors: ["#7fb650", "#75ab48", "#8bc25b", "#6ca241"], solid: true, visible: true },
  { name: "earth", colors: ["#9a6b43", "#8d603b", "#a7774c"], solid: true, visible: true },
  { name: "stone", colors: ["#aea79d", "#a09a90", "#bab3a8", "#958f86"], solid: true, visible: true },
  { name: "plank", colors: ["#b98f62", "#ad8458"], solid: true, visible: true },
  { name: "wood", colors: ["#6b4f37"], solid: true, visible: true },
  { name: "roof", colors: ["#b5674b", "#a85d43", "#bb6f52"], solid: true, visible: true },
  { name: "leaf", colors: ["#4f9146", "#5c9e50", "#458540", "#6aab59"], solid: true, visible: true },
  { name: "crate", colors: ["#a87f55", "#9c744c", "#b08659"], solid: true, visible: true },
  { name: "orange", colors: ["#FA5D19"], solid: true, visible: true },
  { name: "blue", colors: ["#3D62F8"], solid: true, visible: true },
  { name: "white", colors: ["#f4f3ef"], solid: true, visible: true },
  { name: "iron", colors: ["#3b3d42", "#45474c"], solid: true, visible: true },
  { name: "barrier", colors: ["#000000"], solid: true, visible: false },
];

const BY_ID: BlockDef[] = DEFS.map((d, i) => ({ ...d, id: i + 1 }));
const BY_NAME = new Map<BlockName, BlockDef>(BY_ID.map((d) => [d.name, d]));

export const BLOCK_NAMES: readonly BlockName[] = DEFS.map((d) => d.name);

export function blockId(name: BlockName): BlockId {
  const def = BY_NAME.get(name);
  if (!def) throw new Error(`unknown block "${name}"`);
  return def.id;
}

export function blockDef(id: BlockId): BlockDef | undefined {
  return id > 0 ? BY_ID[id - 1] : undefined;
}
