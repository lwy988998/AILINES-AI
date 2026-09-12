/**
 * Student Brain v0.1 — 长期记忆（StudentMemory）写入。
 *
 * 去重策略（第一版不引入向量数据库）：
 *   同一 userId 下，内容经归一化后的 contentKey 完全相同 → 判定为同一条记忆，
 *   不重复插入，而是「合并」：重要度取较高者、置信度取较高者、重新激活。
 *   数据库层还有 @@unique([userId, contentKey]) 作为最终兜底，
 *   并发插入触发 P2002 时回退到合并路径。
 */

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createLogger, toLogError } from '@/lib/log';
import { toStudentBrainMemory } from '@/lib/student-brain/context';
import type { StudentBrainMemory } from '@/lib/student-brain/context';
import { StudentBrainStorageError, StudentBrainValidationError } from '@/lib/student-brain/errors';
import { normalizeOptionalNumber, normalizeOptionalText, requireUserId } from '@/lib/student-brain/identity';
import { DEFAULT_MEMORY_CONFIDENCE, DEFAULT_MEMORY_IMPORTANCE, MAX_MEMORY_SOURCE_LENGTH, clampConfidence, clampImportance } from '@/lib/student-brain/limits';
import { sanitizeMemoryContent, toMemoryContentKey } from '@/lib/student-brain/memoryContent';
import { STUDENT_MEMORY_TYPES, isStudentMemoryType } from '@/lib/student-brain/types';
import type { StudentMemoryType } from '@/lib/student-brain/types';

const logger = createLogger('student-brain');

export type AddStudentMemoryInput = {
  userId: string;
  content: string;
  /** preference | weakness | strength | goal | habit | context | observation，缺省 observation。 */
  type?: string | null;
  /** 1-10，缺省 5。 */
  importance?: number | string | null;
  /** 0-1，缺省 0.6。 */
  confidence?: number | string | null;
  source?: string | null;
  sourceId?: string | null;
};

export type AddStudentMemoryResult = {
  /** true = 新建；false = 命中已有记忆（未重复插入）。 */
  created: boolean;
  duplicate: boolean;
  /** 命中已有记忆时，本次的重要度是否更高并被采用。 */
  importanceUpgraded: boolean;
  memory: StudentBrainMemory;
};

type NormalizedMemoryInput = {
  type: StudentMemoryType;
  content: string;
  contentKey: string;
  importance: number;
  confidence: number;
  source: string | null;
  sourceId: string | null;
};

function normalizeMemoryInput(input: AddStudentMemoryInput): NormalizedMemoryInput {
  const content = sanitizeMemoryContent(typeof input.content === 'string' ? input.content : '');
  if (!content) throw new StudentBrainValidationError('记忆内容不能为空。');

  let type: StudentMemoryType = 'observation';
  const rawType = normalizeOptionalText(input.type);
  if (rawType) {
    if (!isStudentMemoryType(rawType)) {
      throw new StudentBrainValidationError(`记忆类型不合法，可选值：${STUDENT_MEMORY_TYPES.join(' / ')}。`);
    }
    type = rawType;
  }

  return {
    type,
    content,
    contentKey: toMemoryContentKey(content),
    importance: clampImportance(normalizeOptionalNumber(input.importance, 'importance') ?? DEFAULT_MEMORY_IMPORTANCE),
    confidence: clampConfidence(normalizeOptionalNumber(input.confidence, 'confidence') ?? DEFAULT_MEMORY_CONFIDENCE),
    source: normalizeOptionalText(input.source)?.slice(0, MAX_MEMORY_SOURCE_LENGTH) ?? null,
    sourceId: normalizeOptionalText(input.sourceId)?.slice(0, MAX_MEMORY_SOURCE_LENGTH) ?? null,
  };
}

/** 命中已有记忆：合并而不是新增。 */
async function mergeExistingMemory(existingId: string, incoming: NormalizedMemoryInput, existing: {
  importance: number;
  confidence: number;
  type: string;
}): Promise<AddStudentMemoryResult> {
  const importanceUpgraded = incoming.importance > existing.importance;
  const row = await prisma.studentMemory.update({
    where: { id: existingId },
    data: {
      importance: importanceUpgraded ? incoming.importance : existing.importance,
      confidence: Math.max(existing.confidence, incoming.confidence),
      active: true,
      ...(existing.type === 'observation' && incoming.type !== 'observation' ? { type: incoming.type } : {}),
    },
  });

  return { created: false, duplicate: true, importanceUpgraded, memory: toStudentBrainMemory(row) };
}

/**
 * 新增一条长期记忆（自动去重）。
 * 重复内容不会无限插入，只会刷新重要度 / 置信度。
 */
export async function addStudentMemory(input: AddStudentMemoryInput): Promise<AddStudentMemoryResult> {
  const userId = requireUserId(input.userId);
  const incoming = normalizeMemoryInput(input);

  try {
    const existing = await prisma.studentMemory.findUnique({
      where: { userId_contentKey: { userId, contentKey: incoming.contentKey } },
      select: { id: true, importance: true, confidence: true, type: true },
    });

    if (existing) {
      logger.debug('student memory duplicate skipped', {
        operation: 'addStudentMemory',
        userId,
        memoryId: existing.id,
      });
      return await mergeExistingMemory(existing.id, incoming, existing);
    }

    try {
      const row = await prisma.studentMemory.create({
        data: {
          userId,
          type: incoming.type,
          content: incoming.content,
          contentKey: incoming.contentKey,
          importance: incoming.importance,
          confidence: incoming.confidence,
          source: incoming.source,
          sourceId: incoming.sourceId,
        },
      });
      return { created: true, duplicate: false, importanceUpgraded: false, memory: toStudentBrainMemory(row) };
    } catch (error) {
      // 并发下同一 contentKey 被同时插入 → 回退到合并路径
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const raced = await prisma.studentMemory.findUnique({
          where: { userId_contentKey: { userId, contentKey: incoming.contentKey } },
          select: { id: true, importance: true, confidence: true, type: true },
        });
        if (raced) return await mergeExistingMemory(raced.id, incoming, raced);
      }
      throw error;
    }
  } catch (error) {
    if (error instanceof StudentBrainValidationError) throw error;
    logger.error('add student memory failed', {
      operation: 'addStudentMemory',
      userId,
      type: incoming.type,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('学习记忆保存失败，请稍后重试。');
  }
}
