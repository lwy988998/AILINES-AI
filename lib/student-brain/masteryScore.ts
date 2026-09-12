/**
 * Student Brain v0.1 — 掌握度算法（纯函数，可单测、可解释）。
 *
 * 设计原则：简单、稳定、单调、有界。不做任何机器学习。
 *
 *   masteryScore ∈ [0, 100]
 *   答对：加分，且分数越高加得越少（趋近 100 时增幅递减）
 *   答错：扣分，且分数越高扣得越多（已「熟练」的知识点出错更值得警惕）
 *   任何一次判定至少产生 1 分变化，保证不会被卡死；但 score 永远夹在 0-100
 *
 * 公式：
 *   factor      = 0.5 + 0.5 × judgementConfidence     // 本次判定的可信度
 *   correct     : Δ = +max(1, round(20 × (1 − score/100) × factor))
 *   incorrect   : Δ = −max(1, round(12 × (0.5 + score/200) × factor))
 *
 * 示例（judgementConfidence = 0.6 → factor = 0.8）：
 *   score 0   答对 → +16 → 16
 *   score 16  答对 → +13 → 29
 *   score 29  答对 → +11 → 40     （同样的「答对」，增幅在递减）
 *   score 40  答错 → −7  → 33
 *   score 0   答错 → −5  → 0      （不会小于 0）
 *   score 100 答对 → 0   → 100    （不会大于 100）
 *
 * 存储字段 confidence 与「本次判定的可信度」是两件事：
 *   - confidence（入库）= 该生在此知识点上历史正确率的指数移动平均，学习率 0.2
 *       next = clamp(confidence + 0.2 × (observed − confidence), 0, 1)
 *   - judgementConfidence（入参）= 本次判定本身有多可信，仅作为分数变化权重，不落库
 */

import { clampConfidence, clampMasteryScore } from '@/lib/student-brain/limits';
import type { MasteryLevel, MasteryResult } from '@/lib/student-brain/types';

/** 满分状态下单次答对的基础增幅。 */
export const BASE_CORRECT_GAIN = 20;
/** 零分状态下单次答错的基础扣分。 */
export const BASE_INCORRECT_PENALTY = 12;
/** 单次判定的最小变化量（正负号由结果决定）。 */
export const MIN_SCORE_DELTA = 1;
/** confidence 的指数移动平均学习率。 */
export const CONFIDENCE_LEARNING_RATE = 0.2;
/** 调用方未提供判定可信度时的默认值。 */
export const DEFAULT_JUDGEMENT_CONFIDENCE = 0.6;

export type MasteryScoreInput = {
  /** 当前掌握度，允许传入越界值，内部会先 clamp。 */
  masteryScore: number;
  /** 已存储的置信度（0-1，历史正确率的 EWMA）。 */
  confidence: number;
  /** 本次判定的可信度（0-1），作为分数变化的权重。 */
  judgementConfidence: number;
  /** 本次学习结果。 */
  result: MasteryResult;
};

export type MasteryScoreUpdate = {
  /** 更新后的掌握度（0-100 整数）。 */
  masteryScore: number;
  /** 更新后的置信度（0-1）。 */
  confidence: number;
  /** 实际生效的分数变化量（已考虑 0-100 边界夹取）。 */
  delta: number;
};

/** 判定可信度对单次分数变化的影响系数：0.5（完全不确定）~ 1（完全确定）。 */
export function confidenceFactor(judgementConfidence: number): number {
  return 0.5 + 0.5 * clampConfidence(judgementConfidence);
}

/** 掌握度分级：按 0-20 / 21-40 / 41-60 / 61-80 / 81-100 分档。 */
export function masteryLevelOf(masteryScore: number, exposureCount = 1): MasteryLevel {
  if (exposureCount <= 0) return 'unknown';

  const score = clampMasteryScore(masteryScore);
  if (score <= 20) return 'almost_none';
  if (score <= 40) return 'weak';
  if (score <= 60) return 'average';
  if (score <= 80) return 'proficient';
  return 'mastered';
}

/** 由一次学习结果推导出新的 masteryScore / confidence。 */
export function nextMasteryScore(input: MasteryScoreInput): MasteryScoreUpdate {
  const current = clampMasteryScore(input.masteryScore);
  const storedConfidence = clampConfidence(input.confidence);
  const factor = confidenceFactor(input.judgementConfidence);

  const rawDelta = input.result === 'correct'
    ? BASE_CORRECT_GAIN * (1 - current / 100) * factor
    : -BASE_INCORRECT_PENALTY * (0.5 + current / 200) * factor;

  const magnitude = Math.max(MIN_SCORE_DELTA, Math.round(Math.abs(rawDelta)));
  const signedDelta = input.result === 'correct' ? magnitude : -magnitude;
  const nextScore = clampMasteryScore(current + signedDelta);

  const observed = input.result === 'correct' ? 1 : 0;
  const nextConfidence = clampConfidence(storedConfidence + CONFIDENCE_LEARNING_RATE * (observed - storedConfidence));

  return {
    masteryScore: nextScore,
    confidence: nextConfidence,
    delta: nextScore - current,
  };
}
