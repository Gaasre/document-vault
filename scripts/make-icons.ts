/**
 * Draws Document Vault's icons from one picture of the Vault mark, a round
 * vault door with a five-spoke wheel:
 *
 *   apps/web/public/favicon.svg           the browser tab: ink, or light in a dark tab
 *   apps/web/public/favicon.ico           16 and 32 px, for browsers without SVG favicons
 *   apps/web/public/apple-touch-icon.png  180 px, a phone's home screen
 *   docs/logo.svg                         the README
 *
 *   bun scripts/make-icons.ts
 *
 * packages/ui/src/vault-mark draws the same door inside the app; change both together.
 */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

/** The page's text and ground colours, from packages/ui's tokens. */
const INK = "#17171a";
const INK_ON_DARK = "#f3f3f4";
const PAPER = "#f4f4f2";

/** A rounded tile's corner on the 26-unit grid, as on a phone's home screen. */
const TILE_RADIUS = 5.85;

const SPOKES = [0, 72, 144, 216, 288]
  .map(
    (angle) =>
      `<g transform="rotate(${angle} 14 13)"><rect x="13.475" y="8.1" width="1.05" height="4.9" rx="0.525"/><circle cx="14" cy="8.1" r="1"/></g>`,
  )
  .join("");

/** The door as a mask on the 26-unit grid: hinges and door in white, the groove and the wheel cut out. */
const DOOR_MASK = `<mask id="door" maskUnits="userSpaceOnUse" x="0" y="0" width="26" height="26">
    <g fill="#fff"><rect x="2" y="7.2" width="2.6" height="3.4" rx="0.9"/><rect x="2" y="15.4" width="2.6" height="3.4" rx="0.9"/><circle cx="14" cy="13" r="10"/></g>
    <circle cx="14" cy="13" r="7.8" fill="none" stroke="#000" stroke-width="0.75"/>
    <g fill="#000">${SPOKES}<circle cx="14" cy="13" r="1.75"/></g>
    <circle cx="14" cy="13" r="0.7" fill="#fff"/>
  </mask>`;

/** The door alone, in the ink of the tab it sits in. */
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26">
  <title>Document Vault</title>
  <style>
    .door { fill: ${INK}; }
    @media (prefers-color-scheme: dark) { .door { fill: ${INK_ON_DARK}; } }
  </style>
  <defs>${DOOR_MASK}</defs>
  <rect class="door" width="26" height="26" mask="url(#door)"/>
</svg>
`;

/**
 * The paper door on an ink tile, `size` pixels wide. `radius` 0 gives a square
 * the phone rounds itself; a tiny tile draws its door larger to stay legible.
 */
function tile(size: number, radius: number, scale = 0.64): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 26 26">
  <title>Document Vault</title>
  <defs>${DOOR_MASK}</defs>
  <rect width="26" height="26" rx="${radius}" fill="${INK}"/>
  <g transform="translate(13 13) scale(${scale}) translate(-13 -13)"><rect width="26" height="26" fill="${PAPER}" mask="url(#door)"/></g>
</svg>
`;
}

function png(svg: string): Promise<Buffer> {
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

/** An .ico file holding PNG images, which every browser since 2007 reads. */
function ico(images: Array<{ size: number; data: Buffer }>): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); // an icon, not a cursor
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size, 0);
    entry.writeUInt8(size, 1);
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)]);
}

const publicDir = new URL("../apps/web/public/", import.meta.url);
const icoImages = await Promise.all(
  [16, 32].map(async (size) => ({ size, data: await png(tile(size, TILE_RADIUS, 0.8)) })),
);

await writeFile(new URL("favicon.svg", publicDir), FAVICON);
await writeFile(new URL("favicon.ico", publicDir), ico(icoImages));
await writeFile(new URL("apple-touch-icon.png", publicDir), await png(tile(180, 0)));
await writeFile(new URL("../docs/logo.svg", import.meta.url), tile(96, TILE_RADIUS));
