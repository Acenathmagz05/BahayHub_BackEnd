import { QueryFailedError } from 'typeorm';

export function isPostgresErrorCode(
  error: unknown,
  ...codes: string[]
): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }

  const driverError = error.driverError as { code?: string } | undefined;
  return typeof driverError?.code === 'string' && codes.includes(driverError.code);
}
