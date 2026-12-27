'use client';

import {
  Chip,
  Link,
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
import type { Issue, IssueDetectionReport } from '@/server/api/issues';

interface IssueDetectionCardProps {
  title: string;
  description: string;
  metric: string;
  report: IssueDetectionReport<Issue> | null;
}

const MAX_ROWS = 50;

function formatPercent(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}%` : 'n/a';
}

export function IssueDetectionCard({
  title,
  description,
  metric,
  report,
}: IssueDetectionCardProps) {
  const matched = report?.matched ?? [];
  const total = report?.total ?? 0;
  const matchedCount = report?.matchedCount ?? 0;
  const matchPercent = report?.matchPercent;
  const visibleMatches = matched.slice(0, MAX_ROWS);

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>{title}</CardTitle>
          <TargetInfo metric={metric} />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {description}
        </Typography>
      </CardHeader>

      <CardContent>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip
            color={matchedCount > 0 ? 'success' : 'default'}
            label={`${matchedCount} of ${total} issues match`}
          />
          <Chip label={`${formatPercent(matchPercent)} match rate`} />
        </Stack>

        {total === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No issues fetched for the selected window.
          </Typography>
        ) : null}

        {total > 0 && matchedCount === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No issues matched this detector for the selected window.
          </Typography>
        ) : null}

        {total > 0 && matchedCount > 0 ? (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Issue</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Evidence</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleMatches.map((match) => {
                    const label = match.item.key
                      ? `${match.item.key} ${match.item.title}`
                      : match.item.title;
                    return (
                      <TableRow key={match.item.id} hover>
                        <TableCell>
                          {match.item.url ? (
                            <Link
                              href={match.item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              underline="hover"
                            >
                              {label}
                            </Link>
                          ) : (
                            label
                          )}
                        </TableCell>
                        <TableCell>{match.item.status}</TableCell>
                        <TableCell>{match.evidence.description}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {matchedCount > MAX_ROWS ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {`Showing first ${MAX_ROWS} of ${matchedCount} matches`}
              </Typography>
            ) : null}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
