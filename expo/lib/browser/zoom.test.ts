import { expect, test } from "bun:test";

import { buildZoomScript, clampZoom, fitZoom, zoomIn, zoomOut } from "./zoom";

test("steps move through the list and stop at the ends", () => {
  expect(zoomIn(100)).toBe(110);
  expect(zoomOut(100)).toBe(90);
  expect(zoomIn(300)).toBe(300);
  expect(zoomOut(30)).toBe(30);
  expect(zoomIn(105)).toBe(110);
});

test("clamp keeps zoom in range and whole", () => {
  expect(clampZoom(5)).toBe(30);
  expect(clampZoom(999)).toBe(300);
  expect(clampZoom(Number.NaN)).toBe(100);
  expect(clampZoom(87.6)).toBe(88);
});

test("auto fit shrinks a pane to the screen's layout and never grows past 100", () => {
  expect(fitZoom(400, 400, false)).toBe(100);
  expect(fitZoom(196, 400, false)).toBe(49);
  expect(fitZoom(390, 400, true)).toBe(38);
  expect(fitZoom(0, 400, false)).toBe(100);
  expect(fitZoom(800, 400, false)).toBe(100);
});

test("zoom script sets and clears the page zoom", () => {
  expect(buildZoomScript(150)).toContain("var z=1.5");
  expect(buildZoomScript(100)).toContain("var z=1");
});
