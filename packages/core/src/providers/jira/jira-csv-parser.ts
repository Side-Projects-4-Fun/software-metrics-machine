import type { TimeZoneProvider } from '../../infrastructure/timezone-provider';
import { parseCsvRows } from '../../infrastructure/csv';

export type JiraCsvComment = {
  createdAt: string;
  author?: string;
  body: string;
};

export type JiraCsvRecord = {
  key: string;
  id: string;
  title: string;
  description?: string;
  status: string;
  assignee?: string;
  author?: string;
  createdAt: string;
  updatedAt?: string;
  closedAt?: string;
  labels: string[];
  storyPoints?: number;
  issueType?: string;
  projectKey?: string;
  comments: JiraCsvComment[];
};

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

export function parseCsv(content: string): string[][] {
  return parseCsvRows(content);
}

type JiraCsvDateParts = {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
};

const JIRA_CSV_DATE_PATTERN =
  /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i;

export function parseJiraCsvDate(
  value: string,
  timeZoneProvider?: TimeZoneProvider
): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const match = trimmed.match(JIRA_CSV_DATE_PATTERN);
  if (!match) {
    return parseFallbackDate(trimmed);
  }

  const parts = parseJiraCsvDateParts(match);
  if (!parts) {
    return undefined;
  }

  if (timeZoneProvider) {
    return timeZoneProvider.toUtcIsoFromWallTime(parts);
  }

  return new Date(
    Date.UTC(parts.year, parts.month, parts.day, parts.hours, parts.minutes, parts.seconds)
  ).toISOString();
}

function parseFallbackDate(value: string): string | undefined {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function parseJiraCsvDateParts(match: RegExpMatchArray): JiraCsvDateParts | undefined {
  const day = Number(match[1]);
  const month = MONTHS[match[2].toLowerCase()];
  const rawYear = Number(match[3]);
  const year = match[3].length === 2 ? (rawYear < 70 ? 2000 + rawYear : 1900 + rawYear) : rawYear;
  const minutes = Number(match[5]);
  const seconds = match[6] ? Number(match[6]) : 0;
  const hours = parseHours(Number(match[4]), match[7]);

  if (month === undefined || !isValidTimeParts(day, hours, minutes, seconds)) {
    return undefined;
  }

  const wallTimeAsUtc = new Date(Date.UTC(year, month, day, hours, minutes, seconds));
  if (!matchesDateParts(wallTimeAsUtc, year, month, day)) {
    return undefined;
  }

  return { year, month, day, hours, minutes, seconds };
}

function parseHours(hours: number, meridiem?: string): number {
  const normalized = meridiem?.toUpperCase();
  if (normalized === 'AM' && hours === 12) {
    return 0;
  }
  if (normalized === 'PM' && hours !== 12) {
    return hours + 12;
  }
  return hours;
}

function isValidTimeParts(day: number, hours: number, minutes: number, seconds: number): boolean {
  return (
    day >= 1 &&
    day <= 31 &&
    hours >= 0 &&
    hours <= 23 &&
    minutes >= 0 &&
    minutes <= 59 &&
    seconds >= 0 &&
    seconds <= 59
  );
}

function matchesDateParts(wallTimeAsUtc: Date, year: number, month: number, day: number): boolean {
  return (
    !Number.isNaN(wallTimeAsUtc.getTime()) &&
    wallTimeAsUtc.getUTCFullYear() === year &&
    wallTimeAsUtc.getUTCMonth() === month &&
    wallTimeAsUtc.getUTCDate() === day
  );
}

function buildHeaderIndex(header: string[]): Map<string, number[]> {
  const indexes = new Map<string, number[]>();

  header.forEach((name, index) => {
    const key = name.trim();
    const existing = indexes.get(key) ?? [];
    existing.push(index);
    indexes.set(key, existing);
  });

  return indexes;
}

function readCell(row: string[], header: Map<string, number[]>, name: string): string {
  const index = header.get(name)?.[0];
  return index === undefined ? '' : (row[index] ?? '').trim();
}

function readCells(row: string[], header: Map<string, number[]>, name: string): string[] {
  return (header.get(name) ?? [])
    .map((index) => (row[index] ?? '').trim())
    .filter((value) => value.length > 0);
}

function parseStoryPoints(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseComment(
  value: string,
  timeZoneProvider?: TimeZoneProvider
): JiraCsvComment | undefined {
  const firstSeparator = value.indexOf(';');
  const secondSeparator = value.indexOf(';', firstSeparator + 1);

  if (firstSeparator < 0 || secondSeparator < 0) {
    return undefined;
  }

  const createdAt = parseJiraCsvDate(value.slice(0, firstSeparator), timeZoneProvider);
  if (!createdAt) {
    return undefined;
  }

  const author = value.slice(firstSeparator + 1, secondSeparator).trim();

  return {
    createdAt,
    author: author || undefined,
    body: value.slice(secondSeparator + 1).trim(),
  };
}

export function parseJiraCsv(
  content: string,
  timeZoneProvider?: TimeZoneProvider
): JiraCsvRecord[] {
  const rows = parseCsv(content);
  if (rows.length === 0) {
    return [];
  }

  const header = buildHeaderIndex(rows[0]);

  return rows
    .slice(1)
    .filter((row) => row.some((cell) => cell.trim().length > 0))
    .map((row) => {
      const key = readCell(row, header, 'Issue key');
      const labels = readCells(row, header, 'Labels')
        .flatMap((value) => value.split(','))
        .map((label) => label.trim())
        .filter((label) => label.length > 0);

      const comments = readCells(row, header, 'Comment')
        .map((value) => parseComment(value, timeZoneProvider))
        .filter((comment): comment is JiraCsvComment => comment !== undefined);
      const storyPointsCell =
        readCell(row, header, 'Story Points') ||
        readCell(row, header, 'Custom field (Story Points)');

      return {
        key,
        id: key,
        title: readCell(row, header, 'Summary'),
        description: readCell(row, header, 'Description') || undefined,
        status: readCell(row, header, 'Status') || 'UNKNOWN',
        assignee: readCell(row, header, 'Assignee') || 'Unassigned',
        author: readCell(row, header, 'Reporter') || readCell(row, header, 'Creator') || undefined,
        createdAt: parseJiraCsvDate(readCell(row, header, 'Created'), timeZoneProvider) ?? '',
        updatedAt: parseJiraCsvDate(readCell(row, header, 'Updated'), timeZoneProvider),
        closedAt: parseJiraCsvDate(readCell(row, header, 'Resolved'), timeZoneProvider),
        labels,
        storyPoints: parseStoryPoints(storyPointsCell),
        issueType: readCell(row, header, 'Issue Type') || undefined,
        projectKey: readCell(row, header, 'Project key') || undefined,
        comments,
      };
    })
    .filter((record) => record.key.length > 0);
}
