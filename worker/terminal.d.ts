// Types for worker/terminal.js, so the written pages' builder (pages/site.ts) can replay the card in an article.

export function isTerminal(userAgent: string | null | undefined): boolean;
export function cardFrames(): ReadonlyArray<Readonly<{ wait: number; data: string }>>;
export function plainCard(): string;
