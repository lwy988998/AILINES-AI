// AILINES AI — 额度结算决策纯逻辑测试（零依赖，直接导入 lib/membership/billing.ts）
// 覆盖：额度不足、生成失败/质量失败/保存失败不扣、成功只扣一次、聊天 fallback 不扣、
//       聊天成功扣一次、刷新（恢复会话）不重复扣。
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyChargeToUsage,
  shouldChargeAssistantChat,
  shouldChargeLearnGeneration,
} from '../lib/membership/billing.ts';

function successOutcome(overrides = {}) {
  return {
    usageAllowed: true,
    generated: true,
    fallbackUsed: false,
    qualityValid: true,
    canPersistSession: true,
    sessionSaved: true,
    ...overrides,
  };
}

test('额度不足：usageAllowed=false 时不计费', () => {
  assert.equal(shouldChargeLearnGeneration(successOutcome({ usageAllowed: false })), false);
});

test('恢复会话（刷新/重复请求命中会话）：generated=false 时不重复计费', () => {
  assert.equal(shouldChargeLearnGeneration(successOutcome({ generated: false })), false);
});

test('AI 兜底（fallbackUsed=true）：不计费', () => {
  assert.equal(shouldChargeLearnGeneration(successOutcome({ fallbackUsed: true })), false);
});

test('质量校验失败：不计费', () => {
  assert.equal(shouldChargeLearnGeneration(successOutcome({ qualityValid: false })), false);
});

test('会话保存失败（需要持久化时）：不计费', () => {
  assert.equal(shouldChargeLearnGeneration(successOutcome({ sessionSaved: false })), false);
});

test('无需持久化会话（canPersistSession=false）且质量通过：计费', () => {
  // 不需要保存会话时，sessionSaved 不参与决策
  assert.equal(shouldChargeLearnGeneration(successOutcome({ canPersistSession: false, sessionSaved: false })), true);
});

test('成功生成并通过全部门禁：只计费一次（返回 true）', () => {
  assert.equal(shouldChargeLearnGeneration(successOutcome()), true);
});

test('学习聊天：fallback 回答不计费，真实回答计费', () => {
  assert.equal(shouldChargeAssistantChat({ fallbackUsed: true }), false);
  assert.equal(shouldChargeAssistantChat({ fallbackUsed: false }), true);
});

test('applyChargeToUsage：计费时 used+1/remaining-1，未计费时不变', () => {
  assert.deepEqual(applyChargeToUsage({ used: 2, remaining: 48 }, true), { used: 3, remaining: 47 });
  assert.deepEqual(applyChargeToUsage({ used: 2, remaining: 48 }, false), { used: 2, remaining: 48 });
  assert.deepEqual(applyChargeToUsage({ used: 50, remaining: 0 }, true), { used: 51, remaining: 0 });
});

test('完整计费流程（模拟 learn 页面）：失败链路全程不扣，成功链路只扣一次', () => {
  // 失败链路：额度不足 -> 不生成 -> 不扣
  const exhausted = successOutcome({ usageAllowed: false });
  assert.equal(shouldChargeLearnGeneration(exhausted), false);

  // 失败链路：AI 失败返回兜底 -> 质量不通过 -> 不扣
  const aiFailed = successOutcome({ fallbackUsed: true, qualityValid: false });
  assert.equal(shouldChargeLearnGeneration(aiFailed), false);

  // 失败链路：质量通过但保存失败 -> 不扣
  const saveFailed = successOutcome({ sessionSaved: false });
  assert.equal(shouldChargeLearnGeneration(saveFailed), false);

  // 成功链路：扣一次，且 usage 投影只 +1
  const charged = shouldChargeLearnGeneration(successOutcome());
  assert.equal(charged, true);
  assert.deepEqual(applyChargeToUsage({ used: 0, remaining: 3 }, charged), { used: 1, remaining: 2 });
});
