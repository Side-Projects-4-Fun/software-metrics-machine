'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatTargetLabel,
  type FlakyTestDetectionReport,
  type TestTargetKind,
} from '@/lib/metrics/test-detectors';

function formatPercent(value: number): string {
  return Number.isFinite(value) ? `${value.toFixed(2)}%` : 'n/a';
}

function stepKey(
  workflowPath: string,
  jobName: string,
  stepName: string,
  kind?: TestTargetKind
): string {
  return `${workflowPath}::${jobName}::${kind ?? ''}::${stepName}`;
}

export default function FlakyTestsCard({ data }: { data: FlakyTestDetectionReport }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Flaky Test Detection</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-blue-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Assessed steps</p>
            <p className="text-xl font-semibold">{data.total}</p>
          </div>
          <div className="bg-red-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Flaky steps</p>
            <p className="text-xl font-semibold">{data.matchedCount}</p>
          </div>
          <div className="bg-emerald-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Stable steps</p>
            <p className="text-xl font-semibold">{data.unmatchedCount}</p>
          </div>
          <div className="bg-amber-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Flaky share</p>
            <p className="text-xl font-semibold">{formatPercent(data.matchPercent)}</p>
          </div>
        </div>

        {data.matchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Flaky steps</h3>
            {data.summary?.rerunFlakySteps ? (
              <p className="mb-2 text-xs text-amber-700">
                {data.summary.rerunFlakySteps} flagged from a failed rerun on the same commit
              </p>
            ) : null}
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
                    {match.item.rerunFlake ? (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-700">
                        rerun
                      </span>
                    ) : null}
                  </span>
                  <span className="text-red-600 whitespace-nowrap">
                    {match.item.failures}/{match.item.runs} failed
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            No flaky steps detected in the selected window.
          </p>
        )}

        {data.unmatchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Stable steps</h3>
            <ul className="space-y-1 text-sm text-gray-600">
              {data.unmatched.map((step) => (
                <li
                  key={stepKey(step.workflowPath, step.jobName, step.stepName, step.kind)}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1"
                >
                  <span className="truncate">
                    {formatTargetLabel(step.kind, step.jobName)} / {step.stepName}
                  </span>
                  <span className="whitespace-nowrap">{step.runs} runs</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
