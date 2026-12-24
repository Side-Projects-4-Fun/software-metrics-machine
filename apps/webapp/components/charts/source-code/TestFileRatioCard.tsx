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
import type { OneToOneTestFilesDetectionReport } from '@/server/api/sourceCode';

type TestFileRatioCardProps = {
  report: OneToOneTestFilesDetectionReport | null;
};

function formatPercent(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}%` : 'n/a';
}

export function TestFileRatioCard({ report }: TestFileRatioCardProps) {
  const summary = report?.summary;
  const totalProductionFiles = summary?.totalProductionFiles ?? report?.total ?? 0;
  const oneToOnePairs = summary?.oneToOnePairs ?? report?.matchedCount ?? 0;
  const oneToOnePercent = summary?.oneToOnePercent ?? report?.matchPercent;
  const unmatched = report?.unmatched ?? [];

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <CardTitle>1:1 Test File Mapping</CardTitle>
          <TargetInfo metric="code-one-to-one-test-files" />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Production files mapped to exactly one test file (1:1).
        </Typography>
      </CardHeader>

      <CardContent>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip
            color={oneToOnePairs > 0 ? 'success' : 'default'}
            label={`${oneToOnePairs} of ${totalProductionFiles} production files mapped 1:1`}
          />
          <Chip label={`${formatPercent(oneToOnePercent)} 1:1 proportion`} />
          <Chip label={`${summary?.productionFilesWithoutTests ?? 0} without tests`} />
          <Chip label={`${summary?.productionFilesWithMultipleTests ?? 0} with multiple tests`} />
          <Chip label={`${summary?.orphanTestFileCount ?? 0} orphan test files`} />
          <Chip
            label={`${(summary?.testFilesPerProductionFile ?? 0).toFixed(2)} test files per production file`}
          />
        </Stack>

        {totalProductionFiles === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No production files found in the selected repository scope.
          </Typography>
        ) : null}

        {unmatched.length > 0 ? (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Production files not mapped 1:1
            </Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Production file</TableCell>
                    <TableCell align="right">Test files</TableCell>
                    <TableCell>Tests</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {unmatched.map((item) => (
                    <TableRow key={item.productionFile} hover>
                      <TableCell>{item.productionFile}</TableCell>
                      <TableCell align="right">{item.testFileCount}</TableCell>
                      <TableCell>
                        {item.testFiles.length > 0 ? item.testFiles.join(', ') : 'No test files'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        ) : null}

        {Array.isArray(summary?.orphanTestFiles) && summary.orphanTestFiles.length > 0 ? (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Orphan test files
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {summary.orphanTestFiles.join(', ')}
            </Typography>
          </Box>
        ) : null}
      </CardContent>
    </Card>
  );
}
