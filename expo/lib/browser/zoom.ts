/** The zoom steps a tab moves through, in percent, as a desktop browser offers them. */
export const ZOOM_STEPS = [30, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300] as const;
export const DEFAULT_ZOOM = 100;
export const MIN_ZOOM = ZOOM_STEPS[0];
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return DEFAULT_ZOOM;
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)));
}

/** The next step up from `zoom`, or the largest. */
export function zoomIn(zoom: number): number {
  return ZOOM_STEPS.find((s) => s > zoom) ?? MAX_ZOOM;
}

/** The next step down from `zoom`, or the smallest. */
export function zoomOut(zoom: number): number {
  return [...ZOOM_STEPS].reverse().find((s) => s < zoom) ?? MIN_ZOOM;
}

/**
 * A script that sets the whole page's zoom, layout included, the way a desktop browser's zoom does.
 * Run on every page load and again whenever the tab's zoom changes.
 */
export function buildZoomScript(zoom: number): string {
  const z = clampZoom(zoom) / 100;
  return `(function(){try{var z=${z};var id='__lightning_zoom';var s=document.getElementById(id);
if(!s){s=document.createElement('style');s.id=id;(document.head||document.documentElement).appendChild(s);}
s.textContent=z===1?'':'html{zoom:'+z+' !important}';}catch(e){}})();true;`;
}

/** The widths a page is laid out for before auto zoom shrinks it into its pane: a phone's screen, or a desktop. */
export const DESKTOP_WIDTH = 1024;

/**
 * Auto zoom for a pane `paneWidth` wide: the page lays out as it would on the whole screen (or a desktop, for the
 * desktop site) and is scaled down to fit, so four pages side by side each look like a small whole page.
 * Never above 100%, so a page alone on screen stays as the site made it.
 */
export function fitZoom(paneWidth: number, screenWidth: number, desktop: boolean): number {
  const layout = desktop ? Math.max(DESKTOP_WIDTH, screenWidth) : screenWidth;
  if (!(paneWidth > 0) || !(layout > 0)) return DEFAULT_ZOOM;
  return clampZoom(Math.min(DEFAULT_ZOOM, Math.floor((paneWidth / layout) * 100)));
}
