import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("het tooltabje staat op elke pagina, rechts, en dekt de andere knoppen niet", () => {
  const tab = readFileSync("src/components/ToolsTab.astro", "utf8");
  const base = readFileSync("src/layouts/Base.astro", "utf8");
  const css = readFileSync("src/styles/global.css", "utf8");
  assert.match(base, /<ToolsTab \/>/);
  assert.match(tab, /AD-advies genereren/);
  assert.match(tab, /href="\/ad-advies-generator"/);
  assert.match(tab, /Interventietarief checken/);
  assert.match(tab, /href="\/tools\/interventie-check"/);
  assert.match(tab, /Aanbieders vergelijken/);
  assert.match(tab, /href="\/vergelijken"/);
  assert.match(tab, /aria-expanded/);
  assert.match(tab, /aria-controls="ap-tools-menu"/);
  assert.match(tab, /aria-label="Tools openen"/);
  assert.match(tab, /Escape/);
  assert.match(tab, /right: 0/);
  assert.match(tab, /top: 9\.5rem/);
  assert.equal(tab.includes("ap-sticky"), false);
  assert.equal(tab.includes("ap-dock"), false);
  assert.match(css, /\.ap-dock[\s\S]*z-index:\s*50/);
  assert.match(tab, /z-index:\s*40/);
});
