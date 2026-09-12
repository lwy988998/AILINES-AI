/**
 * Student Brain — 数据库客户端类型（仅类型，无运行时依赖）。
 *
 * Student Brain 的写操作既可以独立执行（内部自己开事务），
 * 也可以加入调用方已经开启的事务（自动学习回流需要「幂等 + 掌握度 + 错题」原子完成）。
 * 用这个联合类型把两种用法统一起来。
 */

import type { Prisma, PrismaClient } from '@prisma/client';

export type StudentBrainDbClient = PrismaClient | Prisma.TransactionClient;
