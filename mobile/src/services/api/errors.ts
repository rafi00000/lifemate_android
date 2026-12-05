import { LocalDbError } from '@/db/types';

export type AppErrorKind = 'validation' | 'notFound' | 'conflict' | 'integrity' | 'unknown';

export class AppError extends Error {
  constructor(
    public readonly kind: AppErrorKind,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof LocalDbError) {
    const map: Record<LocalDbError['code'], AppErrorKind> = {
      VALIDATION: 'validation',
      NOT_FOUND: 'notFound',
      CONFLICT: 'conflict',
      INTEGRITY: 'integrity',
    };
    return new AppError(map[err.code], err.message, err.code);
  }
  if (err instanceof Error && err.message) {
    return new AppError('unknown', err.message);
  }
  return new AppError('unknown', 'Something unexpected happened. Please try again.');
}

export const errorMessage = (err: unknown): string => toAppError(err).message;
