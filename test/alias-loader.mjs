// AILINES AI — node:test 别名解析 loader
// 让 node:test 能解析 TypeScript 路径别名 `@/xxx` -> 项目根目录下的 `xxx.ts`，
// 配合 Node 24 原生 type-stripping（--experimental-strip-types 已默认开启）。
// 使用方式：node --import ./test/alias-loader.mjs --test "test/*.test.mjs"
//
// 另外补两类 Next/TS 源码里存在、但纯 Node ESM 无法直接解析的写法：
//   1. `next/server`、`next/headers` 这类包内子路径（Next 打包器可省略 .js）
//   2. `./log` 这类省略扩展名的相对导入
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { existsSync, statSync } from 'node:fs';

const ROOT = path.resolve(import.meta.dirname, '..');

const EXTENSIONS = ['.ts', '.tsx'];

/** 只接受真实文件：目录（例如 @/lib/student-brain）必须继续解析到它的 index.ts。 */
function isFile(target) {
  try {
    return existsSync(target) && statSync(target).isFile();
  } catch {
    return false;
  }
}

/** 依次尝试 原样 / +.ts / +.tsx / 目录下的 index.ts(x)，返回存在的文件 URL。 */
function resolveExisting(base) {
  const candidates = [
    base,
    ...EXTENSIONS.map((extension) => `${base}${extension}`),
    ...EXTENSIONS.map((extension) => path.join(base, `index${extension}`)),
  ];
  const target = candidates.find((candidate) => isFile(candidate));
  return target ? pathToFileURL(target).href : null;
}

export async function resolve(specifier, context, nextResolve) {
  // 1) Next 包内子路径：next/server -> next/server.js
  if (specifier.startsWith('next/') && !specifier.endsWith('.js') && !specifier.endsWith('.mjs') && !specifier.endsWith('.cjs')) {
    return nextResolve(`${specifier}.js`, context);
  }

  // 2) 路径别名 @/xxx -> <root>/xxx.ts
  if (specifier.startsWith('@/')) {
    const resolved = resolveExisting(path.join(ROOT, specifier.slice(2)));
    if (resolved) return { url: resolved, shortCircuit: true };
    return nextResolve(specifier, context);
  }

  // 3) 省略扩展名的相对导入（例如 lib/log-context.ts 里的 './log'）
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier) && context.parentURL) {
    const parentPath = fileURLToPath(context.parentURL);
    const resolved = resolveExisting(path.resolve(path.dirname(parentPath), specifier));
    if (resolved) return { url: resolved, shortCircuit: true };
  }

  return nextResolve(specifier, context);
}
