// Regenerates public/apple-touch-icon-180.png. Run: node scripts/make-icon.mjs
//
// Writes an opaque 180x180 RGB PNG by hand (node:zlib is the only thing needed), because
// the repo takes no image dependency. Colour type 2 means the file has no alpha channel at
// all, which is what iOS wants: it composites icon transparency onto black and applies its
// own rounded-rect mask, so the source must be square, opaque and un-rounded.
//
// The art is the app's own palette: three bars standing in for the three macro rows.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const SIZE = 180;
const BG = [0x11, 0x13, 0x1a]; // --bg
const LEFT = 31;
const BARS = [
  { top: 46, height: 20, width: 118, rgb: [0x5a, 0xc8, 0xa8] }, // --accent
  { top: 80, height: 20, width: 92, rgb: [0x5a, 0xc8, 0xa8] },
  { top: 114, height: 20, width: 62, rgb: [0xe8, 0xa3, 0x3d] }, // --over
];

const stride = SIZE * 3 + 1; // one filter byte per scanline
const raw = Buffer.alloc(SIZE * stride);
for (let y = 0; y < SIZE; y++) {
  const row = y * stride;
  raw[row] = 0; // filter type 0 (none)
  for (let x = 0; x < SIZE; x++) {
    let colour = BG;
    for (const bar of BARS) {
      if (y >= bar.top && y < bar.top + bar.height && x >= LEFT && x < LEFT + bar.width) colour = bar.rgb;
    }
    const p = row + 1 + x * 3;
    raw[p] = colour[0];
    raw[p + 1] = colour[1];
    raw[p + 2] = colour[2];
  }
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type 2: truecolour RGB, no alpha
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
writeFileSync(new URL("../public/apple-touch-icon-180.png", import.meta.url), png);
console.log(`wrote ${png.length} bytes`);
