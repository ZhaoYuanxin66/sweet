import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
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
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function blendPixel(buf, idx, r, g, b, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  const inv = 1 - a;
  buf[idx] = Math.round(buf[idx] * inv + r * a);
  buf[idx + 1] = Math.round(buf[idx + 1] * inv + g * a);
  buf[idx + 2] = Math.round(buf[idx + 2] * inv + b * a);
  buf[idx + 3] = 255;
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);

  // Warm cream paper background (#FBF7F0) with subtle warm radial glow (#F4E4D1)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x / size) * 2 - 1;
      const ny = (y / size) * 2 - 1;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const t = Math.max(0, 1 - dist * 0.7);
      buf[idx] = Math.round(251 - 6 * (1 - t));
      buf[idx + 1] = Math.round(244 - 8 * (1 - t));
      buf[idx + 2] = Math.round(230 - 12 * (1 - t));
      buf[idx + 3] = 255;
    }
  }

  // Soft Polaroid card behind the heart
  const cardPadX = size * 0.16;
  const cardPadTop = size * 0.14;
  const cardPadBot = size * 0.14;
  const cornerR = size * 0.08;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const left = cardPadX;
      const right = size - cardPadX;
      const top = cardPadTop;
      const bottom = size - cardPadBot;

      const cx = Math.max(left + cornerR, Math.min(right - cornerR, x));
      const cy = Math.max(top + cornerR, Math.min(bottom - cornerR, y));
      const d = Math.hypot(x - cx, y - cy);

      if (d <= cornerR + 3) {
        if (d > cornerR) {
          const shadowAlpha = Math.max(0, 1 - (d - cornerR) / 3) * 0.14;
          blendPixel(buf, idx, 160, 118, 92, shadowAlpha);
        } else {
          blendPixel(buf, idx, 255, 253, 249, 1);
        }
      }
    }
  }

  // Washi tape strip on top (#E9B872)
  for (let y = Math.floor(size * 0.09); y < Math.ceil(size * 0.19); y++) {
    for (let x = Math.floor(size * 0.36); x < Math.ceil(size * 0.64); x++) {
      const idx = (y * size + x) * 4;
      blendPixel(buf, idx, 233, 184, 114, 0.85);
    }
  }

  // Terracotta peach heart (#E07A5F) in the center
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hx = ((x - size * 0.5) / (size * 0.24));
      const hy = -((y - size * 0.52) / (size * 0.24));
      // Classic implicit heart curve: (x^2 + y^2 - 1)^3 - x^2 * y^3 <= 0
      const a = hx * hx + hy * hy - 1;
      const val = a * a * a - hx * hx * hy * hy * hy;
      if (val <= 0.04) {
        const idx = (y * size + x) * 4;
        const aa = val <= 0 ? 1 : Math.max(0, 1 - val / 0.04);
        // Subtle gradient from coral (#E88B72) to warm terracotta (#D96B4F)
        const grad = (y / size);
        const r = Math.round(234 - 16 * grad);
        const g = Math.round(138 - 28 * grad);
        const b = Math.round(112 - 28 * grad);
        blendPixel(buf, idx, r, g, b, aa);
      }
    }
  }

  return encodePng(size, size, buf);
}

const targets = [
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 }
];

for (const t of targets) {
  const png = renderIcon(t.size);
  fs.writeFileSync(path.join(outDir, t.name), png);
  console.log(`Generated ${t.name} (${t.size}x${t.size}, ${png.length} bytes)`);
}
