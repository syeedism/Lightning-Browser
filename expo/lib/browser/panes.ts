// The live page of each tab, so the bar and the tools can act on it from any screen.
export type PaneHandle = {
  back: () => void;
  forward: () => void;
  reload: () => void;
  load: (url: string) => void;
  /** Runs a script in the page. Missing where pages can't be scripted. */
  inject?: (code: string) => void;
};

const panes = new Map<string, PaneHandle>();

export function registerPane(id: string, handle: PaneHandle) {
  panes.set(id, handle);
  return () => {
    if (panes.get(id) === handle) panes.delete(id);
  };
}

export function paneOf(id: string): PaneHandle | undefined {
  return panes.get(id);
}
