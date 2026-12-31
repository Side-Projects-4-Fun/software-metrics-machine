import { describe, expect, it } from 'vitest';
import { parseCsv, parseJiraCsv, parseJiraCsvDate } from '../jira-csv-parser';
import { TimeZoneProvider } from '../../../infrastructure/timezone-provider';

const HEADER =
  'Summary,Issue key,Issue Type,Status,Project key,Assignee,Reporter,Created,Updated,Resolved,Labels,Labels,Description,Comment,Comment';

describe('Jira CSV parser', () => {
  describe('parseCsv', () => {
    it('handles quoted commas, escaped quotes and embedded newlines', () => {
      const rows = parseCsv('a,b,c\n"one, two","quote ""inside""","line one\nline two"\n');

      expect(rows).toEqual([
        ['a', 'b', 'c'],
        ['one, two', 'quote "inside"', 'line one\nline two'],
      ]);
    });

    it('strips a UTF-8 BOM from the first header', () => {
      const rows = parseCsv('\uFEFFSummary,Issue key\nFix,KAN-1\n');

      expect(rows[0]).toEqual(['Summary', 'Issue key']);
    });
  });

  describe('parseJiraCsvDate', () => {
    it('parses the Jira export date format as UTC', () => {
      expect(parseJiraCsvDate('09/Oct/26 12:15 PM')).toBe('2026-10-09T12:15:00.000Z');
      expect(parseJiraCsvDate('06/Sep/26 7:20 PM')).toBe('2026-09-06T19:20:00.000Z');
    });

    it('handles midnight and noon', () => {
      expect(parseJiraCsvDate('01/Jan/26 12:00 AM')).toBe('2026-01-01T00:00:00.000Z');
      expect(parseJiraCsvDate('01/Jan/26 12:00 PM')).toBe('2026-01-01T12:00:00.000Z');
    });

    it('interprets wall-clock values in the provided timezone', () => {
      const madrid = new TimeZoneProvider('Europe/Madrid');

      expect(parseJiraCsvDate('09/Oct/26 12:15 PM', madrid)).toBe('2026-10-09T10:15:00.000Z');
      expect(parseJiraCsvDate('09/Jan/26 12:15 PM', madrid)).toBe('2026-01-09T11:15:00.000Z');
    });

    it('returns undefined for empty or invalid values', () => {
      expect(parseJiraCsvDate('')).toBeUndefined();
      expect(parseJiraCsvDate('not a date')).toBeUndefined();
    });

    it('parses seconds and applies the two-digit year cutoff', () => {
      expect(parseJiraCsvDate('09/Oct/26 12:15:30 PM')).toBe('2026-10-09T12:15:30.000Z');
      expect(parseJiraCsvDate('01/Jan/69 12:00 AM')).toBe('2069-01-01T00:00:00.000Z');
      expect(parseJiraCsvDate('01/Jan/70 12:00 AM')).toBe('1970-01-01T00:00:00.000Z');
    });

    it('returns undefined for invalid calendar dates and out-of-range times', () => {
      expect(parseJiraCsvDate('31/Feb/26 10:00 AM')).toBeUndefined();
      expect(parseJiraCsvDate('01/Foo/26 10:00 AM')).toBeUndefined();
      expect(parseJiraCsvDate('01/Jan/26 13:00 PM')).toBeUndefined();
    });

    it('falls back to standard date parsing for ISO timestamps', () => {
      expect(parseJiraCsvDate('2026-10-09T12:15:00.000Z')).toBe('2026-10-09T12:15:00.000Z');
    });
  });

  describe('parseJiraCsv', () => {
    it('maps the export, including repeated Labels and Comment columns', () => {
      const content = [
        HEADER,
        '"Fix, checkout",KAN-1,Bug,Done,KAN,Alice,Bob,09/Oct/26 12:15 PM,10/Oct/26 09:00 AM,10/Oct/26 09:05 AM,smm,feature,"Line one\nLine two","10/Oct/26 09:05 AM;user-1;Looks good","11/Oct/26 10:00 AM;user-2;Done; thanks"',
      ].join('\n');

      const records = parseJiraCsv(content);

      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        key: 'KAN-1',
        id: 'KAN-1',
        title: 'Fix, checkout',
        status: 'Done',
        assignee: 'Alice',
        author: 'Bob',
        createdAt: '2026-10-09T12:15:00.000Z',
        updatedAt: '2026-10-10T09:00:00.000Z',
        closedAt: '2026-10-10T09:05:00.000Z',
        labels: ['smm', 'feature'],
        issueType: 'Bug',
        projectKey: 'KAN',
      });
      expect(records[0].comments).toEqual([
        { createdAt: '2026-10-10T09:05:00.000Z', author: 'user-1', body: 'Looks good' },
        { createdAt: '2026-10-11T10:00:00.000Z', author: 'user-2', body: 'Done; thanks' },
      ]);
    });

    it('parses story points from the Story Points column', () => {
      const content = [
        'Summary,Issue key,Story Points',
        'Fix bug,KAN-1,5',
        'Unestimated,KAN-2,',
        'Not numeric,KAN-3,large',
      ].join('\n');

      const records = parseJiraCsv(content);

      expect(records[0].storyPoints).toBe(5);
      expect(records[1].storyPoints).toBeUndefined();
      expect(records[2].storyPoints).toBeUndefined();
    });

    it('parses story points from the Custom field (Story Points) column', () => {
      const content = ['Summary,Issue key,Custom field (Story Points)', 'Fix bug,KAN-1,3.5'].join(
        '\n'
      );

      const records = parseJiraCsv(content);

      expect(records[0].storyPoints).toBe(3.5);
    });

    it('defaults status and assignee when the export leaves them empty', () => {
      const content = [HEADER, 'Untitled,KAN-2,Task,,KAN,,,09/Oct/26 12:15 PM,,,,,,,'].join('\n');

      const records = parseJiraCsv(content);

      expect(records[0].status).toBe('UNKNOWN');
      expect(records[0].assignee).toBe('Unassigned');
      expect(records[0].author).toBeUndefined();
    });
  });
});
