'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatTargetLabel,
  type TestFailureRateDetectionReport,
  type TestTargetKind,
} from '@/lib/metrics/test-detectors';

function formatPercent(value: number): string {
  return Number.isFinite(value) ? `${(value * 100).toFixed(2)}%` : 'n/a';
}

function stepKey(
  workflowPath: string,
  jobName: string,
  stepName: string,
  kind?: TestTargetKind
): string {
  return `${workflowPath}::${jobName}::${kind ?? ''}::${stepName}`;
}

export default function TestFailureRateCard({ data }: { data: TestFailureRateDetectionReport }) {
  const overallFailureRate = data.summary?.overallFailureRate ?? Number.NaN;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Test Failure Rate</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-blue-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Assessed steps</p>
            <p className="text-xl font-semibold">{data.total}</p>
          </div>
          <div className="bg-red-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Failing steps</p>
            <p className="text-xl font-semibold">{data.matchedCount}</p>
          </div>
          <div className="bg-emerald-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Passing steps</p>
            <p className="text-xl font-semibold">{data.unmatchedCount}</p>
          </div>
          <div className="bg-amber-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Overall failure rate</p>
            <p className="text-xl font-semibold">{formatPercent(overallFailureRate)}</p>
          </div>
        </div>

        {data.matchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Failing steps</h3>
            <ul className="space-y-1 text-sm">
              {data.matched.map((match) => (
                <li
                  key={stepKey(
                    match.item.workflowPath,
                    match.item.jobName,
                    match.item.stepName,
                    match.item.kind
                  )}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1"
                >
                  <span className="truncate">
                    {formatTargetLabel(match.item.kind, match.item.jobName)} / {match.item.stepName}
                  </span>
                  <span className="text-red-600 whitespace-nowrap">
                    {formatPercent(match.item.failureRate)} ({match.item.failures}/{match.item.runs}
                    )
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            No failing test steps detected in the selected window.
          </p>
        )}

        {data.unmatchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Passing steps</h3>
            <ul className="space-y-1 text-sm text-gray-600">
              {data.unmatched.map((step) => (
                <li
                  key={stepKey(step.workflowPath, step.jobName, step.stepName, step.kind)}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1"
                >
                  <span className="truncate">
                    {formatTargetLabel(step.kind, step.jobName)} / {step.stepName}
                  </span>
                  <span className="whitespace-nowrap">
                    {formatPercent(step.failureRate)} ({step.failures}/{step.runs})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
