/**
 * Student Brain v0.1 — 知识点识别与落库。
 *
 * 知识点按 (subject, name) 唯一。AI 侧只需要给出「学科 + 名称」，
 * 这里负责 find-or-create，避免同一个知识点被重复登记。
 */

import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { createLogger, toLogError } from '@/lib/log';
import { StudentBrainStorageError, StudentBrainValidationError } from '@/lib/student-brain/errors';
import { normalizeKnowledgePointName, normalizeOptionalTextWithLimit, normalizeSubject } from '@/lib/student-brain/identity';
import { MAX_ID_LENGTH, MAX_KNOWLEDGE_POINT_DESCRIPTION_LENGTH } from '@/lib/student-brain/limits';
import type { KnowledgePointInput } from '@/lib/student-brain/types';

const logger = createLogger('student-brain');

type DbClient = PrismaClient | Prisma.TransactionClient;

export type KnowledgePointRecord = {
  id: string;
  subject: string;
  name: string;
  description: string | null;
  parentId: string | null;
};

export type NormalizedKnowledgePointInput = {
  subject: string;
  name: string;
  description: string | null;
  parentId: string | null;
};

/** 校验 + 归一化知识点入参（纯函数，不含数据库访问）。 */
export function normalizeKnowledgePointInput(input: KnowledgePointInput): NormalizedKnowledgePointInput {
  const subject = normalizeSubject(input?.subject);
  const name = normalizeKnowledgePointName(input?.name);

  if (!subject) throw new StudentBrainValidationError('知识点缺少学科（subject）。');
  if (!name) throw new StudentBrainValidationError('知识点缺少名称（name）。');

  return {
    subject,
    name,
    description: normalizeOptionalTextWithLimit(input.description, MAX_KNOWLEDGE_POINT_DESCRIPTION_LENGTH),
    parentId: normalizeOptionalTextWithLimit(input.parentId, MAX_ID_LENGTH),
  };
}

/**
 * 按 (subject, name) upsert 一个知识点。
 * tx 可选：需要与其他写操作原子提交时传入事务客户端。
 */
export async function resolveKnowledgePoint(
  input: KnowledgePointInput,
  client: DbClient = prisma,
): Promise<KnowledgePointRecord> {
  const normalized = normalizeKnowledgePointInput(input);

  try {
    return await client.knowledgePoint.upsert({
      where: { subject_name: { subject: normalized.subject, name: normalized.name } },
      create: {
        subject: normalized.subject,
        name: normalized.name,
        description: normalized.description,
        parentId: normalized.parentId,
      },
      update: {
        ...(normalized.description ? { description: normalized.description } : {}),
        ...(normalized.parentId ? { parentId: normalized.parentId } : {}),
      },
      select: { id: true, subject: true, name: true, description: true, parentId: true },
    });
  } catch (error) {
    logger.error('resolve knowledge point failed', {
      operation: 'resolveKnowledgePoint',
      subject: normalized.subject,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('知识点保存失败，请稍后重试。');
  }
}
