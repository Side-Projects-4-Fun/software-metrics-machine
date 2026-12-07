'use client';

import {
  Alert,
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
import type { TestSmellsDetectionReport } from '@/server/api/sourceCode';

type TestSmellsCardProps = {
  report: TestSmellsDetectionReport | null;
};

export function TestSmellsCard({ report }: TestSmellsCardProps) {
  const summary = report?.summary;
  const smellCounts = Object.entries(summary?.smellCounts ?? {})
    .filter(([, count]) => count > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const smellyTests = report?.matched ?? [];
  const failedFiles = summary?.failedFiles ?? 0;

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>Test Smells</CardTitle>
          <TargetInfo metric="code-test-smells" />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Test smells detected in the local test suite.
        </Typography>
      </CardHeader>

      <CardContent>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip color={(summary?.smellCount ?? 0) > 0 ? 'warning' : 'success'} label={`${summary?.smellCount ?? 0} smells`} />
          <Chip label={`${summary?.testsWithSmells ?? 0} of ${summary?.testsAnalyzed ?? 0} tests affected`} />
          <Chip label={`${(summary?.smellsPerTest ?? 0).toFixed(2)} smells per test`} />
          <Chip label={`${summary?.filesAnalyzed ?? 0} files analyzed`} />
          {failedFiles > 0 ? <Chip color="error" label={`${failedFiles} failed files`} /> : null}
        </Stack>

        {failedFiles > 0 ? (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {failedFiles} test file(s) could not be analyzed. Re-run the detector with
            logging enabled to inspect the affected files.
          </Alert>
        ) : null}

        {smellCounts.length > 0 ? (
          <TableContainer sx={{ maxHeight: 260, mb: 2 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Smell</TableCell>
                  <TableCell align="right">Occurrences</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {smellCounts.map(([name, count]) => (
                  <TableRow key={name} hover>
                    <TableCell>{name}</TableCell>
                    <TableCell align="right">{count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            No test smells detected in the persisted analysis.
          </Typography>
        )}

        {smellyTests.length > 0 ? (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Tests with smells
            </Typography>
            <TableContainer sx={{ maxHeight: 420 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>File</TableCell>
                    <TableCell>Test</TableCell>
                    <TableCell>Smells</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {smellyTests.map((match) => (
                    <TableRow key={`${match.item.filePath}:${match.item.testName}`} hover>
                      <TableCell>
                        <Typography variant="body2">{match.item.testName}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {match.item.filePath}
                        </Typography>
                      </TableCell>
                      <TableCell>{match.item.suiteName}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
                          {match.item.smells.map((smell, index) => (
                            <Chip
                              key={`${smell.name}-${smell.startLine}-${index}`}
                              size="small"
                              label={smell.name}
                            />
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
      </CardContent>
    </Card>
  );
}
