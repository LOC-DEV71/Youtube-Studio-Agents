/** Trees, houses and people come from an image maker on one flat colour: this takes the colour away. */
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { basename, extname, join, resolve, sep } from "node:path";

/** Closer to the background colour than this is background. */
const NEAR = 60;
/** How far from the background a pixel can still be a mix of the two. */
const EDGE = 3;
/** How unlike each other the corners of one flat background may be. */
const UNEVEN = 60;
const MAX_SIDE = 2560;
const MARGIN = 4;

function ffmpeg(args, input) {
  return new Promise((done, fail) => {
    const child = spawn("ffmpeg", ["-v", "error", ...args], { windowsHide: true });
    const out = [];
    let err = "";
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => (err = (err + chunk).slice(-500)));
    child.on("error", fail);
    child.on("close", (code) =>
      code === 0 ? done(Buffer.concat(out)) : fail(new Error(err.trim() || "ffmpeg stopped.")),
    );
    child.stdin.on("error", () => {}); // It closes early when it fails, and says why itself.
    child.stdin.end(input);
  });
}

const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Clears the background of an RGBA picture in place and returns the box around what is left. */
export function clearBackground(pixels, width, height) {
  const at = (x, y) => [...pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)];
  const corners = [at(1, 1), at(width - 2, 1), at(1, height - 2), at(width - 2, height - 2)];
  const back = [0, 1, 2].map((c) => corners.reduce((sum, corner) => sum + corner[c], 0) / 4);
  if (corners.some((corner) => apart(corner, back) > UNEVEN)) {
    throw new Error(
      "The background is not one flat colour up to all four corners. Make the picture again on a plain flat magenta background, with space around the thing.",
    );
  }
  const distance = new Float32Array(width * height);
  for (let i = 0; i < distance.length; i++) {
    distance[i] = Math.hypot(
      pixels[i * 4] - back[0],
      pixels[i * 4 + 1] - back[1],
      pixels[i * 4 + 2] - back[2],
    );
  }
  const before = Buffer.from(pixels);
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (distance[i] < NEAR) {
        pixels[i * 4 + 3] = 0;
        continue;
      }
      // Beside the background a pixel is a mix: the purest one near it shows the thing's own colour.
      let beside = false;
      let purest = i;
      for (let ny = Math.max(0, y - EDGE); ny <= Math.min(height - 1, y + EDGE); ny++) {
        for (let nx = Math.max(0, x - EDGE); nx <= Math.min(width - 1, x + EDGE); nx++) {
          const near = ny * width + nx;
          if (distance[near] < NEAR) beside = true;
          else if (distance[near] > distance[purest]) purest = near;
        }
      }
      const cover = distance[i] / distance[purest];
      if (beside && cover < 0.92) {
        before.copy(pixels, i * 4, purest * 4, purest * 4 + 3);
        pixels[i * 4 + 3] = Math.round(before[i * 4 + 3] * cover);
      }
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) throw new Error("Nothing was left: the thing has the colour of its background.");
  const x = Math.max(0, left - MARGIN);
  const y = Math.max(0, top - MARGIN);
  return {
    x,
    y,
    width: Math.min(width, right + 1 + MARGIN) - x,
    height: Math.min(height, bottom + 1 + MARGIN) - y,
  };
}

export async function cutOut({ file }, { project }) {
  const assets = join(project, "assets");
  const from = resolve(project, String(file));
  if (!from.startsWith(assets + sep) || !/\.(png|jpe?g|webp)$/i.test(from)) {
    throw new Error("Give a png, jpg or webp picture in this film's assets.");
  }
  await stat(from);
  // One size for the whole way: a picture this wide fills more than a full frame.
  const scale = `scale='min(iw,${MAX_SIDE})':'min(ih,${MAX_SIDE})':force_original_aspect_ratio=decrease`;
  const bmp = await ffmpeg([
    "-i",
    from,
    "-frames:v",
    "1",
    "-vf",
    scale,
    "-pix_fmt",
    "bgra",
    "-c:v",
    "bmp",
    "-f",
    "image2pipe",
    "-",
  ]);
  const width = bmp.readInt32LE(18);
  const signed = bmp.readInt32LE(22);
  const height = Math.abs(signed);
  const start = bmp.readUInt32LE(10);
  const row = width * 4;
  const pixels = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const line = signed < 0 ? y : height - 1 - y;
    bmp.copy(pixels, y * row, start + line * row, start + (line + 1) * row);
  }
  const box = clearBackground(pixels, width, height);
  const name = `${basename(from, extname(from))}-cut.png`;
  await ffmpeg(
    [
      ...["-f", "rawvideo", "-pix_fmt", "bgra", "-s", `${width}x${height}`, "-i", "-"],
      ...["-vf", `crop=${box.width}:${box.height}:${box.x}:${box.y}`],
      ...["-frames:v", "1", "-update", "1", "-pix_fmt", "rgba", "-y", join(assets, name)],
    ],
    pixels,
  );
  return { saved: `assets/${name}`, width: box.width, height: box.height };
}

export const CUT_OUT = {
  name: "cut_out",
  description:
    "Takes the flat background away from a picture in assets and trims it, so a tree, house, person or object becomes a layer of its own. The picture must show one thing on one plain flat colour that is not in the thing. Saves <name>-cut.png and returns its size. A few seconds.",
  inputSchema: {
    type: "object",
    properties: { file: { type: "string", description: "Such as assets/oak.png" } },
    required: ["file"],
  },
};
