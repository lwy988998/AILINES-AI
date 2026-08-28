/**
 * 额度结算决策（纯逻辑，无任何依赖，便于 node:test 直接测试）。
 *
 * 原则：只有「用户实际获得的有效产出」才计费——
 *  - 学习内容生成：额度不足、AI 兜底、质量拒绝、会话保存失败、恢复会话时均不计费；
 *  - 学习聊天：只有真正生成有效回答（非 fallback）才计费。
 */

export type LearningGenerationBillingOutcome = {
  /** 额度是否允许本次生成（false = 页面直接返回 pending，不生成、不计费） */
  usageAllowed: boolean;
  /** 本次是否为全新生成（false = 从会话恢复的旧内容，不计费） */
  generated: boolean;
  /** AI 兜底/内容未生成完成（fallback 答案，不计费） */
  fallbackUsed: boolean;
  /** 内容是否通过质量校验 */
  qualityValid: boolean;
  /** 是否需要持久化学习会话 */
  canPersistSession: boolean;
  /** 会话保存是否成功（需要持久化时，保存失败不计费） */
  sessionSaved: boolean;
};

/**
 * 学习内容生成是否应该扣除 learn_generate 额度。
 * 调用时机：内容已通过全部质量门禁、会话保存结果已知、即将成功返回用户之前。
 */
export function shouldChargeLearnGeneration(outcome: LearningGenerationBillingOutcome): boolean {
  if (!outcome.usageAllowed) return false;
  if (!outcome.generated) return false;
  if (outcome.fallbackUsed) return false;
  if (!outcome.qualityValid) return false;
  if (outcome.canPersistSession && !outcome.sessionSaved) return false;
  return true;
}

/**
 * 学习聊天是否应该扣除 assistant_chat 额度。
 * fallbackUsed 为 true 表示失败兜底/不可用回答，不计费。
 */
export function shouldChargeAssistantChat(input: { fallbackUsed: boolean }): boolean {
  return !input.fallbackUsed;
}

/**
 * 把一次计费（或不计费）投影到返回给前端的 usage 字段。
 * 保持 used/remaining 与真实扣费一致，避免 fallback 时前端误显示已消耗额度。
 */
export function applyChargeToUsage(usage: { used: number; remaining: number }, charged: boolean) {
  return {
    used: usage.used + (charged ? 1 : 0),
    remaining: Math.max(usage.remaining - (charged ? 1 : 0), 0),
  };
}
