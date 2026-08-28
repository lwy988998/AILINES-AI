// AILINES AI — parseAIJson 测试
// 覆盖：合法 JSON、markdown 代码块、尾逗号/全角引号修复、截断 JSON 前缀修复、
//       完全不可解析时抛出 AIClientError(json_parse_error)。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./alias-loader.mjs', import.meta.url));

const { parseAIJson } = await import('../lib/ai/parseAIJson.ts');
const { AIClientError } = await import('../lib/ai/aiClient.ts');

test('解析合法 JSON', () => {
  assert.deepEqual(parseAIJson('{"a":1,"b":[2,3]}'), { a: 1, b: [2, 3] });
});

test('解析 markdown fenced JSON', () => {
  assert.deepEqual(parseAIJson('```json\n{"ok":true}\n```'), { ok: true });
});

test('修复尾逗号', () => {
  assert.deepEqual(parseAIJson('{"a":1,"b":[1,2,]}'), { a: 1, b: [1, 2] });
});

test('修复全角引号（当作字符串定界符时）', () => {
  assert.deepEqual(parseAIJson('{“title”: “学习咖啡拉花”, “step”: 1}'), { title: '学习咖啡拉花', step: 1 });
});

test('修复截断 JSON：取最长可解析前缀', () => {
  const truncated = '{"a":1,"b":{"c":[1,2,3]}} trailing garbage';
  const parsed = parseAIJson(truncated);
  assert.deepEqual(parsed, { a: 1, b: { c: [1, 2, 3] } });
});

test('完全不可解析：抛出 json_parse_error', () => {
  assert.throws(
    () => parseAIJson('抱歉，我无法生成 JSON，只能给一段普通文字说明……'),
    (error) => error instanceof AIClientError && error.type === 'json_parse_error',
  );
});
