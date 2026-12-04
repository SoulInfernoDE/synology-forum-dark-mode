#!/usr/bin/env node
// Renders extension/icons/icon.svg to the PNG sizes of the manifest with a
// headless Firefox (exact SVG rendering). Screenshots have no alpha channel,
// so every size is taken on black and on white and the transparency is
// recovered from the difference (ImageMagick).
//
//   node tools/icons.mjs

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import os from "node:os";
import { Firefox } from "./bidi.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dir = path.join(root, "extension", "icons");
const svg = fs.readFileSync(path.join(dir, "icon.svg"), "utf8");

const ff = await Firefox.launch();
try {
  await ff.start();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "forumdark-icons-"));
  for (const size of [16, 32, 48, 96, 128]) {
    await ff.viewport(size, size);
    const shots = {};
    for (const bg of ["black", "white"]) {
      const html = `<html><body style="margin:0;background:${bg}">` +
        svg.replace(/width="128" height="128"/, `width="${size}" height="${size}"`) + `</body></html>`;
      await ff.go("data:text/html;base64," + Buffer.from(html).toString("base64"));
      const res = await ff.send("browsingContext.captureScreenshot", { context: ff.context, clip: { type: "box", x: 0, y: 0, width: size, height: size } });
      shots[bg] = path.join(tmp, `${bg}-${size}.png`);
      fs.writeFileSync(shots[bg], Buffer.from(res.data, "base64"));
    }
    // alpha = 1 - (white - black); color = black / alpha.
    const alpha = path.join(tmp, `alpha-${size}.png`);
    execFileSync("convert", [shots.white, shots.black, "-compose", "difference", "-composite", "-negate", "-colorspace", "gray", alpha]);
    const color = path.join(tmp, `color-${size}.png`);
    execFileSync("convert", [shots.black, alpha, "-fx", "v.r==0?0:min(1,u/v.r)", color]);
    execFileSync("convert", [color, alpha, "-alpha", "off", "-compose", "CopyOpacity", "-composite", path.join(dir, `icon-${size}.png`)]);
    console.log("icon", size);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
} finally {
  ff.close();
}
