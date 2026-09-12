/**
 * Student Brain v0.1 — 统一错误类型。
 *
 * 服务层抛出带 HTTP 语义的错误，API 路由据此决定返回 400 还是 500，
 * 避免每个 route 里各写一套 if / else 判断。
 */

export class StudentBrainError extends Error {
  /** 建议返回给客户端的 HTTP 状态码。 */
  readonly status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'StudentBrainError';
    this.status = status;
  }
}

/** 入参不合法（缺失、超长、类型不对）→ 400。 */
export class StudentBrainValidationError extends StudentBrainError {
  constructor(message: string) {
    super(message, 400);
    this.name = 'StudentBrainValidationError';
  }
}

/** 数据读写失败 → 500（对外只暴露中性文案，细节进日志）。 */
export class StudentBrainStorageError extends StudentBrainError {
  constructor(message = '学习档案暂时无法访问，请稍后重试。') {
    super(message, 500);
    this.name = 'StudentBrainStorageError';
  }
}
