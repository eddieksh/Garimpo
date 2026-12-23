// The look of the digits of stack counts at 1440p, learned from the public reference pictures: writes the "1440"
// part of src/wealth/stack-digits.json. The "1080" one is where it starts from.
//
//   node scripts/wealth-digits.mjs <directory of scripts/wealth-fixtures.py> [odd|even]
//
// "odd" and "even" learn from half of the cells, to try the reader on those of the other half.

import { readFileSync, writeFileSync } from "node:fs";

const [directory, half] = process.argv.slice(2);
const FILE = new URL("../src/wealth/stack-digits.json", import.meta.url);
const digits = JSON.parse(readFileSync(FILE, "utf8"));
const { origin } = JSON.parse(readFileSync(new URL("../src/wealth/currency-layout.json", import.meta.url), "utf8"));
const WIDTH = 2560, HEIGHT = 1440, FROM_CELL = 8, TIMES = HEIGHT / 1080;
/** Each picture has another text size; `like` is the 1080p one it looks like. */
const PICTURES = [
  { name: "currency_art_near_count", like: "normal", size: "normal" },
  { name: "currency_art_under_count", like: "normal", size: "medium", times: 1.18 },
  { name: "1440_currency_text_large", like: "large", size: "large" },
  { name: "1440_currency_text_verylarge", like: "verylarge", size: "verylarge" },
];

function likeness(one, other) {
  const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
  const [a, b] = [mean(one), mean(other)];
  let ab = 0, aa = 0, bb = 0;
  one.forEach((value, i) => { ab += (value - a) * (other[i] - b); aa += (value - a) ** 2; bb += (other[i] - b) ** 2; });
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
function resized(from, width, height, toWidth, toHeight) {
  const at = (x, y) => from[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))];
  return Array.from({ length: toWidth * toHeight }, (_, i) => {
    const x = ((i % toWidth) + 0.5) * (width / toWidth) - 0.5, y = (Math.floor(i / toWidth) + 0.5) * (height / toHeight) - 0.5;
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const row = (y) => at(x0, y) * (1 - x + x0) + at(x0 + 1, y) * (x - x0);
    return row(y0) * (1 - y + y0) + row(y0 + 1) * (y - y0);
  });
}
const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];

const learned = {};
for (const { name, like, size, times = 1 } of PICTURES) {
  const pixels = readFileSync(`${directory}/wealth-${name}.bgra`);
  const { slots } = JSON.parse(readFileSync(`${directory}/wealth-${name}-expected.json`, "utf8"));
  const whiteness = (x, y) => Math.min(...pixels.subarray(4 * (y * WIDTH + x), 4 * (y * WIDTH + x) + 3));
  const patch = (left, top, width, height) => Array.from({ length: width * height }, (_, i) => whiteness(left + (i % width), top + Math.floor(i / width)));

  const first = digits["1080"][like];
  const height = Math.round(first.height * TIMES * times);
  let shapes = Object.fromEntries(Object.entries(first.glyphs).map(([sign, { w, data }]) => {
    const width = Math.round(w * TIMES * times);
    return [sign, { width, pixels: resized([...Buffer.from(data, "base64")], w, first.height, width, height) }];
  }));
  const counts = Object.entries(slots).filter(([, count]) => count > 0).filter((_, i) => !half || (i % 2 === 1) === (half === "odd"))
    .map(([slot, count]) => ({ text: String(count), x: origin[0] + Number(slot.split(",")[0]) + FROM_CELL, y: origin[1] + Number(slot.split(",")[1]) + FROM_CELL }));

  /** Where each sign of a count is, knowing which they are. */
  const place = ({ text, x, y }, bottom) => {
    let from = 6, sum = 0;
    const found = [...text].map((sign, i) => {
      const { width, pixels: shape } = shapes[sign];
      let best = { score: -1, left: 0 };
      for (let left = from; left <= from + (i ? 5 : 6); left++) {
        const score = likeness(patch(x + left, y + bottom - height + 1, width, height), shape);
        if (score > best.score) best = { score, left };
      }
      from = best.left + width - 4;
      sum += best.score;
      return { sign, left: best.left };
    });
    return { found, sum: sum / text.length };
  };
  let bottom = 0, reached = 0, left = [];
  for (let round = 0; round < 6; round++) {
    reached = -1;
    for (let at = 20; at <= 38; at++) {
      const sum = counts.reduce((all, count) => all + place(count, at).sum, 0) / counts.length;
      if (sum > reached) [reached, bottom] = [sum, at];
    }
    const seen = {};
    left = [];
    for (const count of counts) {
      const { found } = place(count, bottom);
      left.push(found[0].left);
      for (const { sign, left } of found) (seen[sign] ??= []).push(patch(count.x + left, count.y + bottom - height + 1, shapes[sign].width, height));
    }
    // The middle one of each pixel: what is behind the digits is another thing every time.
    for (const [sign, patches] of Object.entries(seen)) shapes[sign].pixels = shapes[sign].pixels.map((_, i) => middle(patches.map((patch) => patch[i])));
    if (round === 5) console.log(size, { bottom, height, score: reached.toFixed(3), left: [Math.min(...left), Math.max(...left)], signs: Object.entries(seen).map(([sign, { length }]) => `${sign}:${length}`).join(" ") });
  }
  // Only one column of what is around a sign is kept on each side.
  let cut = 0;
  for (const [sign, shape] of Object.entries(shapes)) {
    if (sign === ".") continue;
    const isEmpty = (x) => Array.from({ length: height }, (_, y) => shape.pixels[y * shape.width + x]).every((value) => value < 150);
    let [from, to] = [0, shape.width];
    while (isEmpty(from) && isEmpty(from + 1)) from++;
    while (isEmpty(to - 1) && isEmpty(to - 2)) to--;
    if (sign === "1") cut = from;
    shapes[sign] = { width: to - from, pixels: shape.pixels.filter((_, i) => i % shape.width >= from && i % shape.width < to) };
  }
  left = left.map((x) => x + cut);
  learned[size] = {
    height, startX: [Math.min(...left), Math.max(...left)], baseline: [bottom, bottom],
    glyphs: Object.fromEntries(Object.entries(shapes).map(([sign, { width, pixels }]) => [sign, { w: width, data: Buffer.from(pixels.map(Math.round)).toString("base64") }])),
  };
}

const text = JSON.stringify({ ...digits, "1440": learned }, null, 1);
// One line for each sign.
writeFileSync(half ? `${directory}/stack-digits-${half}.json` : FILE, `${text.replace(/\{[^{}]*\}|\[[^[\]]*\]/g, (leaf) => leaf.replace(/\s+/g, " "))}\n`);
