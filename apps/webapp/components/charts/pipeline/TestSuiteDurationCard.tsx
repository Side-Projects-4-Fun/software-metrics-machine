'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatTargetLabel,
  type TestSuiteDurationDetectionReport,
  type TestTargetKind,
} from '@/lib/metrics/test-detectors';

function formatMinutes(value: number): string {
  return Number.isFinite(value) ? `${value.toFixed(2)} min` : 'n/a';
}

function suiteKey(workflowPath: string, jobName: string, kind?: TestTargetKind): string {
  return `${workflowPath}::${jobName}::${kind ?? ''}`;
}

export default function TestSuiteDurationCard({
  data,
}: {
  data: TestSuiteDurationDetectionReport;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Test Suite Duration</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-blue-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Configured suites</p>
            <p className="text-xl font-semibold">{data.total}</p>
          </div>
          <div className="bg-emerald-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Measured suites</p>
            <p className="text-xl font-semibold">{data.matchedCount}</p>
          </div>
          <div className="bg-amber-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Missing suites</p>
            <p className="text-xl font-semibold">{data.unmatchedCount}</p>
          </div>
        </div>

        {data.matchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Measured suites</h3>
            <ul className="space-y-2 text-sm">
              {data.matched.map((match) => (
                <li
                  key={suiteKey(match.item.workflowPath, match.item.jobName, match.item.kind)}
                  className="border-b border-gray-100 pb-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium">
                      {formatTargetLabel(match.item.kind, match.item.jobName)}
                    </span>
                    <span className="whitespace-nowrap">
                      {formatMinutes(match.item.averageMinutes)} avg
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    median {formatMinutes(match.item.medianMinutes)} · min{' '}
                    {formatMinutes(match.item.minMinutes)} · max{' '}
                    {formatMinutes(match.item.maxMinutes)} · latest{' '}
                    {formatMinutes(match.item.latestMinutes)} ({match.item.runs} runs)
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            No measured test suites in the selected window.
          </p>
        )}

        {data.unmatchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Missing suites</h3>
            <ul className="space-y-1 text-sm text-gray-600">
              {data.unmatched.map((suite) => (
                <li
                  key={suiteKey(suite.workflowPath, suite.jobName, suite.kind)}
                  className="truncate"
                >
                  {formatTargetLabel(suite.kind, suite.jobName)} ({suite.workflowPath})
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
