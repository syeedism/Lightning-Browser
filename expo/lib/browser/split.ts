/** The most tabs that share the screen at once. */
export const MAX_PANES = 4;

/** Puts a tab on screen beside the others. Unchanged when it is already there or the screen is full. */
export function addPane(panes: string[], id: string): string[] {
  if (panes.includes(id) || panes.length >= MAX_PANES) return panes;
  return [...panes, id];
}

export function removePane(panes: string[], id: string): string[] {
  return panes.filter((p) => p !== id);
}

/** Shows a tab: one already on screen stays where it is; another takes the place of the active one. */
export function showTab(panes: string[], activeId: string, id: string): string[] {
  if (panes.includes(id)) return panes;
  const at = panes.indexOf(activeId);
  if (at < 0) return [id];
  return panes.map((p, i) => (i === at ? id : p));
}

/** How many panes sit in each row: stacked on a tall screen, side by side on a wide one, two by two for four. */
export function paneRows(count: number, wide: boolean): number[] {
  const n = Math.min(Math.max(count, 1), MAX_PANES);
  if (n === 1) return [1];
  if (n === 4) return [2, 2];
  if (wide) return [n];
  return n === 2 ? [1, 1] : [1, 2];
}
