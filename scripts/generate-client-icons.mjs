/**
 * AILINES AI 客户端壳 —— 临时占位图标生成器（零依赖，只用 node:zlib）。
 *
 * 说明：仓库里没有方形的品牌 App 图标，只有 1536x1024 的横向 logo 和大壁纸，
 * 直接拿来当 App 图标会变形。这里按任务书"可以先用简单临时图标占位"的要求，
 * 用品牌色画一个几何占位图标：
 *   - 深色圆角方（桌面端 / 传统 launcher）
 *   - 天蓝色 "A" 字标
 * 正式品牌图标设计完成后，替换这些文件即可（路径固定）。
 *
 * 用法：node scripts/generate-client-icons.mjs
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const ANDROID_RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');

// ---------------------------------------------------------------------------
// 极简 PNG 编码器（RGBA8）
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// 图形
// ---------------------------------------------------------------------------

const BG_TOP = [0x14, 0x30, 0x4f];
const BG_BOTTOM = [0x0b, 0x17, 0x27];
const MARK_TOP = [0xe0, 0xf2, 0xfe];
const MARK_BOTTOM = [0x38, 0xbd, 0xf8];

function mix(from, to, t) {
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
  ];
}

function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

/** "A" 字标：外三角减内三角得到 Λ 形，再加一条横梁。 */
function insideMark(x, y) {
  const chevron = inTriangle(x, y, 0.5, 0.26, 0.79, 0.80, 0.21, 0.80)
    && !inTriangle(x, y, 0.5, 0.50, 0.66, 0.80, 0.34, 0.80);
  if (chevron) return true;
  return x >= 0.395 && x <= 0.605 && y >= 0.605 && y <= 0.685;
}

function insideBackground(x, y, round) {
  if (round) {
    const dx = x - 0.5;
    const dy = y - 0.5;
    return dx * dx + dy * dy <= 0.25;
  }
  const radius = 0.22;
  const cx = Math.min(Math.max(x, radius), 1 - radius);
  const cy = Math.min(Math.max(y, radius), 1 - radius);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function renderIcon(size, { round = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 3;
  const total = samples * samples;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = (x + (sx + 0.5) / samples) / size;
          const py = (y + (sy + 0.5) / samples) / size;

          if (!insideBackground(px, py, round)) continue;

          const color = insideMark(px, py) ? mix(MARK_TOP, MARK_BOTTOM, py) : mix(BG_TOP, BG_BOTTOM, py);
          r += color[0];
          g += color[1];
          b += color[2];
          a += 255;
        }
      }

      const offset = (y * size + x) * 4;
      rgba[offset] = Math.round(r / total);
      rgba[offset + 1] = Math.round(g / total);
      rgba[offset + 2] = Math.round(b / total);
      rgba[offset + 3] = Math.round(a / total);
    }
  }

  return rgba;
}

// ---------------------------------------------------------------------------
// ICO 容器（Windows）：直接内嵌 PNG，Vista+ 原生支持
// ---------------------------------------------------------------------------

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);

  const directory = Buffer.alloc(16 * images.length);
  let offset = header.length + directory.length;

  images.forEach((image, index) => {
    const entry = 16 * index;
    directory[entry] = image.size >= 256 ? 0 : image.size;
    directory[entry + 1] = image.size >= 256 ? 0 : image.size;
    directory[entry + 2] = 0; // color count
    directory[entry + 3] = 0; // reserved
    directory.writeUInt16LE(1, entry + 4);   // color planes
    directory.writeUInt16LE(32, entry + 6);  // bits per pixel
    directory.writeUInt32LE(image.data.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += image.data.length;
  });

  return Buffer.concat([header, directory, ...images.map((image) => image.data)]);
}

function writeIco(filePath, sizes) {
  const images = sizes.map((size) => ({ size, data: encodePng(size, size, renderIcon(size)) }));
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, encodeIco(images));
  console.log(`  ${path.relative(ROOT, filePath)}  (${sizes.join('/')})`);
}

// ---------------------------------------------------------------------------
// 输出
// ---------------------------------------------------------------------------

function writeIcon(filePath, size, options) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, encodePng(size, size, renderIcon(size, options)));
  console.log(`  ${path.relative(ROOT, filePath)}  (${size}x${size})`);
}

console.log('生成 AILINES AI 客户端占位图标：');

// 桌面端：.ico 自己生成，避免 electron-builder 去 GitHub 下载图标转换工具
writeIco(path.join(ROOT, 'desktop', 'icon.ico'), ICO_SIZES);
writeIcon(path.join(ROOT, 'desktop', 'icon.png'), 512);

// Android：传统 launcher 图标（API < 26）与圆形版本
const DENSITIES = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192],
];

for (const [density, size] of DENSITIES) {
  writeIcon(path.join(ANDROID_RES, `mipmap-${density}`, 'ic_launcher.png'), size);
  writeIcon(path.join(ANDROID_RES, `mipmap-${density}`, 'ic_launcher_round.png'), size, { round: true });
}

console.log('完成。');
