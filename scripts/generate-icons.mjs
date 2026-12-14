import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

mkdirSync('assets', { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Distance from point (px, py) to segment (ax, ay)-(bx, by)
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = clamp(t);
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// Apple-style superellipse (squircle) signed distance approximation
function squircleSdf(nx, ny, radius = 0.86, power = 4.5) {
  const ax = Math.abs(nx) / radius;
  const ay = Math.abs(ny) / radius;
  return Math.pow(Math.pow(ax, power) + Math.pow(ay, power), 1 / power) - 1;
}

function renderGlassIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 2.2 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Normalized coordinates [-1, 1]
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;

      const d = squircleSdf(nx, ny, 0.88, 4.6);
      const mask = 1 - smoothstep(-aa, aa, d);
      if (mask <= 0) continue;

      // Liquid Glass gradient: crisp glacial sky blue -> vibrant Apple blue -> deep sapphire
      const t = clamp((nx * 0.35 + ny * 0.65 + 1) * 0.5);
      let r = 98 + (10 - 98) * t;
      let g = 186 + (112 - 186) * t;
      let b = 255 + (250 - 255) * t;

      // Top-left crystal specular gloss sheen
      const sheenDist = Math.hypot((nx + 0.25) * 0.9, (ny + 0.55) * 1.45);
      const sheen = Math.pow(clamp(1 - sheenDist * 0.95), 2.2) * 0.42;
      r = r + (255 - r) * sheen;
      g = g + (255 - g) * sheen;
      b = b + (255 - b) * sheen;

      // Subtle inner glass rim highlight near edge
      const rim = smoothstep(-0.14, -0.02, d) * (1 - smoothstep(-0.02, 0.02, d));
      const topBias = clamp(0.65 - ny * 0.45, 0.2, 1.0);
      const rimStrength = rim * 0.55 * topBias;
      r = r + (255 - r) * rimStrength;
      g = g + (255 - g) * rimStrength;
      b = b + (255 - b) * rimStrength;

      // Translucent inner frosted card disc behind checkmark
      const innerD = squircleSdf(nx, ny, 0.66, 4.4);
      const innerMask = 1 - smoothstep(-aa * 1.2, aa * 1.2, innerD);
      if (innerMask > 0) {
        const frostAlpha = innerMask * 0.22;
        r = r + (255 - r) * frostAlpha;
        g = g + (255 - g) * frostAlpha;
        b = b + (255 - b) * frostAlpha;
      }

      // Crisp rounded white checkmark (optically balanced)
      const d1 = distToSegment(nx, ny, -0.34, 0.02, -0.08, 0.28);
      const d2 = distToSegment(nx, ny, -0.08, 0.28, 0.38, -0.24);
      const checkDist = Math.min(d1, d2);
      const strokeRadius = size <= 32 ? 0.135 : 0.105;

      // Soft shadow under checkmark
      const sh1 = distToSegment(nx, ny - 0.04, -0.34, 0.02, -0.08, 0.28);
      const sh2 = distToSegment(nx, ny - 0.04, -0.08, 0.28, 0.38, -0.24);
      const shDist = Math.min(sh1, sh2);
      const shMask = (1 - smoothstep(strokeRadius * 0.7, strokeRadius + 0.09, shDist)) * 0.22;
      r = r * (1 - shMask);
      g = g * (1 - shMask);
      b = b * (1 - shMask);

      const checkMask = 1 - smoothstep(strokeRadius - aa * 1.1, strokeRadius + aa * 1.1, checkDist);
      if (checkMask > 0) {
        r = r + (255 - r) * checkMask;
        g = g + (255 - g) * checkMask;
        b = b + (255 - b) * checkMask;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(clamp(r, 0, 255));
      rgba[idx + 1] = Math.round(clamp(g, 0, 255));
      rgba[idx + 2] = Math.round(clamp(b, 0, 255));
      rgba[idx + 3] = Math.round(clamp(mask * 255, 0, 255));
    }
  }

  return encodePng(size, size, rgba);
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICO
  header.writeUInt16LE(entries.length, 4);

  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + 16 * entries.length;
  for (let i = 0; i < entries.length; i++) {
    const { size, png } = entries[i];
    const base = i * 16;
    dir[base] = size >= 256 ? 0 : size;
    dir[base + 1] = size >= 256 ? 0 : size;
    dir[base + 2] = 0;
    dir[base + 3] = 0;
    dir.writeUInt16LE(1, base + 4);
    dir.writeUInt16LE(32, base + 6);
    dir.writeUInt32LE(png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += png.length;
  }

  return Buffer.concat([header, dir, ...entries.map((e) => e.png)]);
}

const png256 = renderGlassIcon(256);
const png64 = renderGlassIcon(64);
const png32 = renderGlassIcon(32);
const png16 = renderGlassIcon(16);

writeFileSync('assets/icon.png', png256);
writeFileSync('assets/tray.png', png32);
writeFileSync(
  'assets/icon.ico',
  buildIco([
    { size: 16, png: png16 },
    { size: 32, png: png32 },
    { size: 64, png: png64 },
    { size: 256, png: png256 },
  ])
);

console.log('Generated assets/icon.ico, assets/icon.png, and assets/tray.png.');
