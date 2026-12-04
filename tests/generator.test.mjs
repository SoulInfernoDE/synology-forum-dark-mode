// Unit tests for the palette, the generator and the hand-written extras.
//   node --test

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
for (const f of ["palette", "generator", "extras"]) {
  vm.runInThisContext(fs.readFileSync(path.join(root, "extension", "lib", f + ".js"), "utf8"));
}
const { Palette: P, Generator: G, Extras: X } = globalThis.ForumDark;
const L = c => { const p = P.parse(c); return P.toOklch(p[0], p[1], p[2])[0]; };
const C = c => { const p = P.parse(c); return P.toOklch(p[0], p[1], p[2])[1]; };
const gen = css => G.generate([{ href: "https://www.synology-forum.de/css.php?css=public:app.less", text: css }]);

test("white cards become the dark card tone, the off-white page sinks below it", () => {
  assert.equal(P.transform("#ffffff", "bg"), "#202326");
  assert.equal(P.transform("white", "bg"), "#202326");
  // Page background of the forum (rgb(243, 244, 245)): darker than the cards.
  assert.ok(L(P.transform("rgb(243, 244, 245)", "bg")) < L("#202326"));
  assert.ok(L(P.transform("rgb(243, 244, 245)", "bg")) > 0.15);
});

test("dark text becomes light, white text on accents stays white", () => {
  assert.ok(L(P.transform("rgb(20, 22, 24)", "text")) > 0.85);
  assert.equal(P.transform("#fff", "text"), "#ffffff");
});

test("accent colors keep their hue", () => {
  const before = P.parse("rgb(48, 113, 178)"), after = P.parse(P.transform("rgb(48, 113, 178)", "text"));
  const h = c => P.toOklch(c[0], c[1], c[2])[2];
  assert.ok(Math.abs(h(before) - h(after)) < 0.05);
  assert.ok(L(P.transform("rgb(48, 113, 178)", "text")) >= 0.77);
});

test("bright accent surfaces are darkened but stay colorful", () => {
  // Lime of the forum's "create thread" button and its header blue.
  for (const c of ["rgb(184, 204, 20)", "rgb(65, 132, 200)"]) {
    const out = P.transform(c, "bg");
    assert.ok(L(out) <= 0.47, c + " -> " + out);
    assert.ok(C(out) > 0.08, c + " keeps its chroma");
  }
});

test("alpha is kept and faint dark tints turn into light tints", () => {
  assert.equal(P.transform("rgba(0,0,0,.08)", "bg"), "rgba(255,255,255,0.08)");
  assert.match(P.transform("rgba(0,0,0,0.6)", "text"), /^rgba\(\d+,\d+,\d+,0\.6\)$/);
});

test("rules get a boosted copy with dark colors only, urls made absolute", () => {
  const out = gen(".a { color: rgb(20, 22, 24); margin: 0px; background: rgb(255, 255, 255) url(\"styles/uix/images/welcome-banner.png\") no-repeat; }").css;
  assert.match(out, /^\.a:not\(#forumdark\)\{color:#[0-9a-f]{6};background-color:#202326;background-image:url\("https:\/\/www\.synology-forum\.de\/styles\/uix\/images\/welcome-banner\.png"\)\}$/);
  assert.doesNotMatch(out, /margin/);
});

test("boost goes before pseudo-elements", () => {
  assert.equal(G.boostSelector("a .b::before"), "a .b:not(#forumdark)::before");
  assert.equal(G.boostSelector("a:hover"), "a:hover:not(#forumdark)");
});

test("colors inside inline SVG images are recolored", () => {
  const svg = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cstyle%3E._xfG%7Bfill:%23141618;%7D%3C/style%3E%3C/svg%3E";
  const out = gen(`.menu-arrow { background-image: url("${svg}"); }`).css;
  assert.doesNotMatch(out, /%23141618/);
  const m = out.match(/url\("(data:image\/svg\+xml,[^"]+)"\)/);
  assert.ok(m);
  const fill = decodeURIComponent(m[1]).match(/fill:(#[0-9a-f]{6})/)[1];
  assert.ok(L(fill) > 0.85);
});

test("media blocks are kept, other at-rules dropped, keyframes with color copied", () => {
  const out = gen("@media (min-width:31em){.a{color:#000}}@font-face{src:url(x.woff2)}@keyframes k{0%{opacity:0;background-color:#fff}}").css;
  assert.match(out, /^@media \(min-width:31em\)\{\.a:not\(#forumdark\)\{color:#[0-9a-f]{6}\}\}/);
  assert.doesNotMatch(out, /font-face/);
  assert.match(out, /@keyframes k\{0%\{opacity:0;background-color:#202326\}\}/);
});

test("inline colors get an exact attribute rule", () => {
  const rule = X.inlineRule("color: rgb(0, 0, 0)");
  assert.match(rule, /^\[style="color: rgb\(0, 0, 0\)"\]:not\(#forumdark\)\{color:#[0-9a-f]{6}!important\}$/);
  assert.ok(L(rule.match(/\{color:(#[0-9a-f]{6})/)[1]) > 0.85);
  const both = X.inlineRule("background-color: #ffff00; color: #000000");
  assert.match(both, /background-color:#[0-9a-f]{6}!important;color:#[0-9a-f]{6}!important/);
  assert.match(X.inlineRule("background: rgb(249, 249, 249); border: 1px solid #ddd"), /background-color:#[0-9a-f]{6}!important;border-color:#[0-9a-f]{6}!important/);
  assert.equal(X.inlineRule("width: 50%"), "");
  assert.equal(X.inlineRule("background: url(x.png) #fff"), "");
  // Quotes in the attribute value are escaped.
  assert.match(X.inlineRule('color: red; font-family: "A"'), /\[style="color: red; font-family: \\"A\\""\]/);
});
