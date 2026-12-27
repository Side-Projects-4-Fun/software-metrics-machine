'use client';

import {
  Box,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TargetInfo } from '@/components/charts/TargetInfo';
import type { CommitTicketReference, IssueDetectionReport } from '@/server/api/issues';

interface CommitTicketLinkageCardProps {
  report: IssueDetectionReport<CommitTicketReference> | null;
}

function formatPercent(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}%` : 'n/a';
}

function readNumber(summary: Record<string, unknown> | undefined, key: string): number {
  const value = summary?.[key];
  return typeof value === 'number' ? value : 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readTicketLinkCounts(
  summary: Record<string, unknown> | undefined
): Array<{ label: string; value: number }> {
  const counts = summary?.ticketLinkCounts;
  if (!isRecord(counts)) {
    return [];
  }

  const entries: Array<{ label: string; value: number }> = [];
  for (const [label, count] of Object.entries(counts)) {
    if (typeof count === 'number') {
      entries.push({ label, value: count });
    }
  }

  return entries.sort(
    (left, right) => right.value - left.value || left.label.localeCompare(right.label)
  );
}

export function CommitTicketLinkageCard({ report }: CommitTicketLinkageCardProps) {
  const summary = report?.summary;
  const totalCommits = readNumber(summary, 'totalCommits');
  const linkedCommits = readNumber(summary, 'linkedCommits');
  const unlinkedCommits = readNumber(summary, 'unlinkedCommits');
  const linkedPercent = readNumber(summary, 'linkedPercent');
  const matches = report?.matched ?? [];
  const linkCounts = readTicketLinkCounts(summary);

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>Commit Ticket Linkage</CardTitle>
          <TargetInfo metric="issue-commit-ticket-linkage" />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Commits whose message references a ticket in the configured issue tracker.
        </Typography>
      </CardHeader>

      <CardContent>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip
            color={linkedCommits > 0 ? 'success' : 'default'}
            label={`${linkedCommits} of ${totalCommits} commits reference a ticket`}
          />
          <Chip label={`${formatPercent(linkedPercent)} linked`} />
          <Chip label={`${unlinkedCommits} unlinked`} />
        </Stack>

        {totalCommits === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No commits fetched for the linkage analysis.
          </Typography>
        ) : (
          <>
            {matches.length > 0 ? (
              <Box sx={{ mb: linkCounts.length > 0 ? 3 : 0 }}>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Commit</TableCell>
                        <TableCell>Author</TableCell>
                        <TableCell>Tickets</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {matches.map((match) => (
                        <TableRow key={match.item.hash} hover>
                          <TableCell>
                            {`${match.item.hash.slice(0, 7)} ${match.item.subject}`}
                          </TableCell>
                          <TableCell>{match.item.author}</TableCell>
                          <TableCell>
                            <Stack
                              direction="row"
                              spacing={0.5}
                              sx={{ flexWrap: 'wrap', gap: 0.5 }}
                            >
                              {match.item.ticketKeys.map((ticketKey) => (
                                <Chip key={ticketKey} label={ticketKey} size="small" />
                              ))}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            ) : null}

            {linkCounts.length > 0 ? (
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Ticket link counts
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Ticket</TableCell>
                        <TableCell align="right">Commits</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {linkCounts.map((entry) => (
                        <TableRow key={entry.label} hover>
                          <TableCell>{entry.label}</TableCell>
                          <TableCell align="right">{entry.value}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
