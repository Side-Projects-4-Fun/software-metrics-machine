'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatTargetLabel,
  type TestSuiteContinuityDetectionReport,
} from '@/lib/metrics/test-detectors';

function formatSharePercent(value: number): string {
  return Number.isFinite(value) ? `${value.toFixed(2)}%` : 'n/a';
}

function formatRatioPercent(value: number): string {
  return Number.isFinite(value) ? `${(value * 100).toFixed(2)}%` : 'n/a';
}

export default function TestSuiteContinuityCard({
  data,
}: {
  data: TestSuiteContinuityDetectionReport;
}) {
  const minCoverage = data.summary?.minCoverage ?? 1;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Test Suite Continuity</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-blue-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Configured targets</p>
            <p className="text-xl font-semibold">{data.total}</p>
          </div>
          <div className="bg-emerald-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Continuous targets</p>
            <p className="text-xl font-semibold">{data.matchedCount}</p>
          </div>
          <div className="bg-amber-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Continuity share</p>
            <p className="text-xl font-semibold">{formatSharePercent(data.matchPercent)}</p>
          </div>
          <div className="bg-red-50 rounded-lg p-3 text-center">
            <p className="text-xs text-gray-500">Targets without runs</p>
            <p className="text-xl font-semibold">{data.summary?.targetsWithoutRuns ?? 0}</p>
          </div>
        </div>

        <p className="mt-2 text-xs text-gray-500">
          Minimum coverage threshold: {formatRatioPercent(minCoverage)}
        </p>

        {data.matchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Continuous targets</h3>
            <ul className="space-y-1 text-sm">
              {data.matched.map((match) => (
                <li
                  key={`${match.item.workflowPath}::${match.item.jobName}::${match.item.kind ?? ''}`}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1"
                >
                  <span className="truncate">
                    {formatTargetLabel(match.item.kind, match.item.jobName)}
                  </span>
                  <span className="text-emerald-600 whitespace-nowrap">
                    {match.item.runsWithJob} of {match.item.runs} runs contain the job
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-4 text-sm text-gray-500">
            No continuously executed test targets detected in the selected window.
          </p>
        )}

        {data.unmatchedCount > 0 ? (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Non-continuous targets</h3>
            <ul className="space-y-1 text-sm text-gray-600">
              {data.unmatched.map((target) => (
                <li
                  key={`${target.workflowPath}::${target.jobName}::${target.kind ?? ''}`}
                  className="flex items-center justify-between gap-3 border-b border-gray-100 pb-1"
                >
                  <span className="truncate">{formatTargetLabel(target.kind, target.jobName)}</span>
                  <span className="whitespace-nowrap">
                    {target.hasRuns
                      ? `${target.runsWithJob} of ${target.runs} runs contain the job`
                      : 'no matching workflow runs'}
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
