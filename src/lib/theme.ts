import { lsGet, lsSet } from "./storage";

export type Theme = "dark" | "light";
export function getTheme(): Theme { return lsGet("fp_theme") === "light" ? "light" : "dark"; }
export function applyTheme(t: Theme = getTheme()) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#ffffff" : "#000000");
}
export function setTheme(t: Theme) { lsSet("fp_theme", t); applyTheme(t); }
