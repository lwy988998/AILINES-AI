// AILINES AI — node:test 别名解析 loader
// 让 node:test 能解析 TypeScript 路径别名 `@/xxx` -> 项目根目录下的 `xxx.ts`，
// 配合 Node 24 原生 type-stripping（--experimental-strip-types 已默认开启）。
// 使用方式：node --import ./test/alias-loader.mjs --test "test/*.test.mjs"
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';

const ROOT = path.resolve(import.meta.dirname, '..');

const EXTENSIONS = ['.ts', '.tsx'];

export async function resolve(specifier, context, nextResolve) {
  if (!specifier.startsWith('@/')) {
    return nextResolve(specifier, context);
  }

  const base = path.join(ROOT, specifier.slice(2));
  const candidates = [base, ...EXTENSIONS.map((extension) => `${base}${extension}`), ...EXTENSIONS.map((extension) => path.join(base, `index${extension}`))];
  const target = candidates.find((candidate) => existsSync(candidate)) || `${base}.ts`;

  return { url: pathToFileURL(target).href, shortCircuit: true };
}
