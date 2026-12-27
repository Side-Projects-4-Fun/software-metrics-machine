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
import type { Issue } from '@/server/api/issues';

interface IssueListCardProps {
  issues: Issue[];
  totalIssues: number;
}

const MAX_ROWS = 100;

export function IssueListCard({ issues, totalIssues }: IssueListCardProps) {
  const sortedIssues = [...issues].sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt)
  );
  const visibleIssues = sortedIssues.slice(0, MAX_ROWS);

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>Issue List</CardTitle>
          <TargetInfo metric="issue-list" />
        </Stack>
      </CardHeader>

      <CardContent>
        {issues.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No issues fetched for the selected window.
          </Typography>
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Issue</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Author</TableCell>
                    <TableCell>Labels</TableCell>
                    <TableCell>Created</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibleIssues.map((issue) => {
                    const label = issue.key ? `${issue.key} ${issue.title}` : issue.title;
                    return (
                      <TableRow key={issue.id} hover>
                        <TableCell>
                          {issue.url ? (
                            <Link
                              href={issue.url}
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
                        <TableCell>{issue.status}</TableCell>
                        <TableCell>{issue.author ?? issue.assignee ?? 'Unknown'}</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                            {(issue.labels ?? []).map((issueLabel) => (
                              <Chip key={issueLabel} label={issueLabel} size="small" />
                            ))}
                          </Stack>
                        </TableCell>
                        <TableCell>{issue.createdAt}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {totalIssues > MAX_ROWS ? (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {`Showing first ${MAX_ROWS} of ${totalIssues} issues`}
              </Typography>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
