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
import type { IssueMetricsResponse } from '@/server/api/issues';

interface IssueSummaryCardProps {
  data: IssueMetricsResponse | null;
}

export function IssueSummaryCard({ data }: IssueSummaryCardProps) {
  const issues = data?.issues ?? [];
  const totalIssues = data?.totalIssues ?? 0;
  const statusCounts = Object.entries(
    issues.reduce<Record<string, number>>((acc, issue) => {
      acc[issue.status] = (acc[issue.status] ?? 0) + 1;
      return acc;
    }, {})
  )
    .map(([status, count]) => ({ status, count }))
    .sort((left, right) => right.count - left.count || left.status.localeCompare(right.status));

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>Issue Summary</CardTitle>
          <TargetInfo metric="issue-total" />
        </Stack>
      </CardHeader>

      <CardContent>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip label={`Provider: ${data?.provider ?? 'unknown'}`} size="small" />
          <Chip
            color={totalIssues > 0 ? 'success' : 'default'}
            label={`${totalIssues} issues`}
            size="small"
          />
        </Stack>

        {totalIssues === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No issues fetched for the selected window.
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Issues</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {statusCounts.map((entry) => (
                  <TableRow key={entry.status} hover>
                    <TableCell>{entry.status}</TableCell>
                    <TableCell align="right">{entry.count}</TableCell>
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
