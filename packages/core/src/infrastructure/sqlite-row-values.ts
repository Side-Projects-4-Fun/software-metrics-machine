import type { SQLOutputValue } from 'node:sqlite';

export function readSqliteText(row: Record<string, SQLOutputValue>, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) {
    return null;
  }

  return typeof value === 'string' ? value : String(value);
}
