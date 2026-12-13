'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TargetInfo } from '@/components/charts/TargetInfo';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DescriptionQualityAssessment,
  DescriptionQualityData,
  DescriptionQualityGrade,
  DescriptionQualitySignalCoverage,
} from './types';

const GRADE_ORDER: DescriptionQualityGrade[] = ['excellent', 'good', 'fair', 'poor', 'missing'];

const GRADE_LABELS: Record<DescriptionQualityGrade, string> = {
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
  missing: 'Missing',
};

const GRADE_COLORS: Record<DescriptionQualityGrade, string> = {
  excellent: '#047857',
  good: '#10b981',
  fair: '#f59e0b',
  poor: '#ef4444',
  missing: '#9ca3af',
};

const GRADE_BADGE_CLASSES: Record<DescriptionQualityGrade, string> = {
  excellent: 'bg-emerald-100 text-emerald-800',
  good: 'bg-green-100 text-green-800',
  fair: 'bg-amber-100 text-amber-800',
  poor: 'bg-red-100 text-red-800',
  missing: 'bg-gray-100 text-gray-700',
};

function toPercentage(value: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return (value / total) * 100;
}

function clampPercentage(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, value));
}

function formatPercentage(value: number): string {
  return `${value.toFixed(1)}%`;
}

function scoreTone(score: number): string {
  if (score >= 80) {
    return 'bg-emerald-50 text-emerald-700';
  }
  if (score >= 60) {
    return 'bg-green-50 text-green-700';
  }
  if (score >= 40) {
    return 'bg-amber-50 text-amber-700';
  }
  return 'bg-red-50 text-red-700';
}

function missingTone(percentage: number): string {
  if (percentage <= 10) {
    return 'bg-emerald-50 text-emerald-700';
  }
  if (percentage <= 30) {
    return 'bg-amber-50 text-amber-700';
  }
  return 'bg-red-50 text-red-700';
}

function SignalCoverageRow({ signal }: { signal: DescriptionQualitySignalCoverage }) {
  return (
    <li>
      <div className="flex items-center justify-between gap-2 text-xs text-gray-600">
        <span className="truncate" title={signal.label}>
          {signal.label}
        </span>
        <span className="shrink-0 font-semibold text-gray-700">
          {formatPercentage(signal.coverage)}
        </span>
      </div>
      <div className="mt-1 h-2 w-full rounded-full bg-gray-100">
        <div
          className="h-2 rounded-full bg-blue-500"
          style={{ width: `${clampPercentage(signal.coverage)}%` }}
        />
      </div>
    </li>
  );
}

function AssessmentRow({ assessment }: { assessment: DescriptionQualityAssessment }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0">
        <a
          href={assessment.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block truncate text-sm font-medium text-blue-700 hover:underline"
          title={assessment.title}
        >
          <span className="text-gray-400">#{assessment.number}</span> {assessment.title}
        </a>
        <p className="truncate text-xs text-gray-500" title={assessment.author}>
          {assessment.author}
        </p>
      </div>
      <span
        className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${GRADE_BADGE_CLASSES[assessment.grade]}`}
      >
        {assessment.score.toFixed(1)} / 100 &middot; {GRADE_LABELS[assessment.grade]}
      </span>
    </li>
  );
}

export default function DescriptionQualityCard({ data }: { data: DescriptionQualityData }) {
  const total = data.totalChangeRequests;
  const missingPercentage = toPercentage(data.missingDescription, total);
  const strongDescriptions = data.gradeDistribution.excellent + data.gradeDistribution.good;
  const strongPercentage = toPercentage(strongDescriptions, total);
  const sortedCoverage = [...data.signalCoverage].sort((a, b) => b.coverage - a.coverage);
  const gradeChartData = GRADE_ORDER.map((grade) => ({
    grade: GRADE_LABELS[grade],
    count: data.gradeDistribution[grade],
    fill: GRADE_COLORS[grade],
  }));

  return (
    <div className="space-y-4">
      <Card className="print:break-inside-avoid">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>Change Request Description Quality</CardTitle>
            <TargetInfo metric="cr-description-quality" />
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Weighted 0-100 score across length, structure, testing evidence, issue references,
            links, code blocks and screenshots.
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            <div className="bg-blue-50 rounded-lg p-3 text-center">
              <p className="text-xs text-gray-500">Total Change Requests</p>
              <p className="text-xl font-bold text-blue-700">{total.toLocaleString('en-US')}</p>
            </div>
            <div className={`rounded-lg p-3 text-center ${scoreTone(data.averageScore)}`}>
              <p className="text-xs text-gray-500">Average Score</p>
              <p className="text-xl font-bold">{data.averageScore.toFixed(1)}</p>
              <p className="text-[11px] text-gray-500">
                median {data.medianScore.toFixed(1)}
              </p>
            </div>
            <div className={`rounded-lg p-3 text-center ${missingTone(missingPercentage)}`}>
              <p className="text-xs text-gray-500">Missing Descriptions</p>
              <p className="text-xl font-bold">{formatPercentage(missingPercentage)}</p>
              <p className="text-[11px] text-gray-500">
                {data.missingDescription.toLocaleString('en-US')} of {total.toLocaleString('en-US')}
              </p>
            </div>
            <div className="bg-emerald-50 rounded-lg p-3 text-center text-emerald-700">
              <p className="text-xs text-gray-500">Good or Excellent</p>
              <p className="text-xl font-bold">{formatPercentage(strongPercentage)}</p>
              <p className="text-[11px] text-gray-500">
                {strongDescriptions.toLocaleString('en-US')} descriptions
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="print:break-inside-avoid">
          <CardHeader>
            <CardTitle>Grade Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={gradeChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="grade" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Change requests">
                  {gradeChartData.map((entry) => (
                    <Cell key={entry.grade} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="print:break-inside-avoid">
          <CardHeader>
            <CardTitle>Signal Coverage</CardTitle>
          </CardHeader>
          <CardContent>
            {sortedCoverage.length === 0 ? (
              <p className="text-sm text-gray-500">No signal coverage data available.</p>
            ) : (
              <ul className="space-y-2">
                {sortedCoverage.map((signal) => (
                  <SignalCoverageRow key={signal.id} signal={signal} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="print:break-inside-avoid">
        <CardHeader>
          <CardTitle>Lowest Scoring Change Requests</CardTitle>
        </CardHeader>
        <CardContent>
          {data.lowestScoring.length === 0 ? (
            <p className="text-sm text-gray-500">No change requests to show.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {data.lowestScoring.map((assessment) => (
                <AssessmentRow key={assessment.id} assessment={assessment} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
