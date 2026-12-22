'use client';

import {
  Box,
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
import type { TestFileReviewCommentsDetectionReport } from '@/server/api/changeRequest';

type TestFileReviewCommentsCardProps = {
  report: TestFileReviewCommentsDetectionReport | null;
};

function formatPercent(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}%` : 'n/a';
}

export function TestFileReviewCommentsCard({ report }: TestFileReviewCommentsCardProps) {
  const summary = report?.summary;
  const testFileComments = report?.matched ?? [];
  const testFileCounts = Object.entries(summary?.testFileCommentCounts ?? {})
    .filter(([, count]) => count > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const totalComments = summary?.totalComments ?? report?.total ?? 0;
  const commentsOnTestFiles = summary?.testFileComments ?? report?.matchedCount ?? 0;
  const share = summary?.testFilePercent ?? report?.matchPercent;
  const missingPathComments = summary?.missingPathComments ?? 0;

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>Test File Review Comments</CardTitle>
          <TargetInfo metric="cr-test-file-review-comments" />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Review comments made on test files in change requests.
        </Typography>
      </CardHeader>

      <CardContent>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip
            color={commentsOnTestFiles > 0 ? 'success' : 'default'}
            label={`${commentsOnTestFiles} of ${totalComments} review comments on test files`}
          />
          <Chip label={`${formatPercent(share)} test file share`} />
          <Chip
            label={`${summary?.changeRequestsWithTestFileComments ?? 0} of ${summary?.totalChangeRequests ?? 0} change requests reviewed on tests`}
          />
          {missingPathComments > 0 ? (
            <Chip color="warning" label={`${missingPathComments} comments without a file path`} />
          ) : null}
        </Stack>

        {totalComments === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No review comments fetched for the selected window.
          </Typography>
        ) : null}

        {testFileCounts.length > 0 ? (
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Test files with review comments
            </Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>File</TableCell>
                    <TableCell align="right">Comments</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {testFileCounts.map(([file, count]) => (
                    <TableRow key={file} hover>
                      <TableCell>{file}</TableCell>
                      <TableCell align="right">{count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        ) : null}

        {testFileComments.length > 0 ? (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Review comments on test files
            </Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Change request</TableCell>
                    <TableCell>File</TableCell>
                    <TableCell>Author</TableCell>
                    <TableCell>Comment</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {testFileComments.map((match) => (
                    <TableRow
                      key={`${match.item.changeRequestNumber}-${match.item.commentId}`}
                      hover
                    >
                      <TableCell>
                        {match.item.changeRequestUrl ? (
                          <Link
                            href={match.item.changeRequestUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            underline="hover"
                          >
                            {`#${match.item.changeRequestNumber} ${match.item.changeRequestTitle}`}
                          </Link>
                        ) : (
                          `#${match.item.changeRequestNumber} ${match.item.changeRequestTitle}`
                        )}
                      </TableCell>
                      <TableCell>{match.item.path ?? 'no file path'}</TableCell>
                      <TableCell>{match.item.author}</TableCell>
                      <TableCell>{match.item.body}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        ) : null}
      </CardContent>
    </Card>
  );
}
