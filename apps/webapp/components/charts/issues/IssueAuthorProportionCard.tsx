'use client';

import {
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
import type { IssueAuthorProportion, IssueDetectionReport } from '@/server/api/issues';

interface IssueAuthorProportionCardProps {
  report: IssueDetectionReport<IssueAuthorProportion> | null;
}

function readNumber(summary: Record<string, unknown> | undefined, key: string): number {
  const value = summary?.[key];
  return typeof value === 'number' ? value : 0;
}

function readString(
  summary: Record<string, unknown> | undefined,
  key: string
): string | undefined {
  const value = summary?.[key];
  return typeof value === 'string' ? value : undefined;
}

export function IssueAuthorProportionCard({ report }: IssueAuthorProportionCardProps) {
  const summary = report?.summary;
  const rows = (report?.matched ?? []).map((match) => match.item);
  const totalTickets = readNumber(summary, 'totalTickets');
  const authorsCount = report?.matchedCount ?? 0;
  const topAuthor = readString(summary, 'topAuthor');
  const topAuthorPercent = readNumber(summary, 'topAuthorPercent');
  const unknownAuthorTickets = readNumber(summary, 'unknownAuthorTickets');

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>Author Proportion</CardTitle>
          <TargetInfo metric="issue-author-proportion" />
        </Stack>
      </CardHeader>

      <CardContent>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip label={`${totalTickets} issues across ${authorsCount} authors`} />
          {topAuthor ? (
            <Chip label={`Top author: ${topAuthor} (${topAuthorPercent.toFixed(2)}%)`} />
          ) : null}
          {unknownAuthorTickets > 0 ? (
            <Chip color="warning" label={`Unknown author: ${unknownAuthorTickets} issues`} />
          ) : null}
        </Stack>

        {rows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No issues fetched for the selected window.
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Author</TableCell>
                  <TableCell align="right">Issues</TableCell>
                  <TableCell align="right">Share</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.author} hover>
                    <TableCell>{row.author}</TableCell>
                    <TableCell align="right">{row.tickets}</TableCell>
                    <TableCell align="right">{`${row.proportionPercent.toFixed(2)}%`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  );
}
