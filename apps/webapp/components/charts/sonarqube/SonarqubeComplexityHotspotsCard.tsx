'use client';

import type { ReactElement } from 'react';
import { useMemo } from 'react';
import {
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { LabelProps } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TargetInfo } from '@/components/charts/TargetInfo';
import { useLinkBuilder } from '@/components/providers/LinkBuilderContext';
import { SonarqubeComponentChartData } from './types';

interface SonarqubeComplexityHotspotsCardProps {
  data: SonarqubeComponentChartData[];
  maxBubbles?: number;
}

interface HotspotTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: SonarqubeComponentChartData }>;
}

const SEVERITY_BANDS = [
  { label: 'Low (<10)', color: '#22c55e' },
  { label: 'Moderate (10–24)', color: '#f59e0b' },
  { label: 'High (≥25)', color: '#ef4444' },
];

const MAX_LABELLED_POINTS = 12;
const OUTLIER_LABEL_COUNT = 6;
const MAX_LABEL_LENGTH = 24;

function severityColor(complexity: number): string {
  if (complexity < 10) {
    return '#22c55e';
  }
  if (complexity < 25) {
    return '#f59e0b';
  }
  return '#ef4444';
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}

function truncateName(name: string): string {
  if (name.length <= MAX_LABEL_LENGTH) {
    return name;
  }
  return `${name.slice(0, MAX_LABEL_LENGTH)}…`;
}

function isFileComponent(component: SonarqubeComponentChartData): boolean {
  const componentType = component.type || component.qualifier;
  return !componentType || componentType === 'FIL';
}

function HotspotTooltip({ active, payload }: HotspotTooltipProps): ReactElement | null {
  const { urlBuilder } = useLinkBuilder();

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const point = payload[0].payload;

  return (
    <div
      className="custom-tooltip"
      style={{ backgroundColor: '#fff', border: '1px solid #ccc', padding: '10px' }}
    >
      <p className="label">{point.name || point.key}</p>
      <p className="intro">{`Complexity: ${point.complexity.toFixed(0)}`}</p>
      <p className="intro">{`Cognitive complexity: ${point.cognitiveComplexity.toFixed(0)}`}</p>
      <p className="intro">{`NLOC: ${point.ncloc.toFixed(0)}`}</p>
      <p className="intro">{`Coverage: ${point.coverage.toFixed(1)}%`}</p>
      <p className="url">
        <a
          href={urlBuilder.getSonarqubeComponentUrl(point.key)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open in SonarQube
        </a>
      </p>
    </div>
  );
}

export default function SonarqubeComplexityHotspotsCard({
  data,
  maxBubbles = 500,
}: SonarqubeComplexityHotspotsCardProps): ReactElement {
  const { urlBuilder } = useLinkBuilder();

  const fileComponents = useMemo(
    () => data.filter((item) => isFileComponent(item) && item.ncloc > 0),
    [data]
  );

  const plotted = useMemo(() => {
    if (fileComponents.length <= maxBubbles) {
      return fileComponents;
    }
    return [...fileComponents].sort((a, b) => b.complexity - a.complexity).slice(0, maxBubbles);
  }, [fileComponents, maxBubbles]);

  const labelledKeys = useMemo(() => {
    const byComplexity = [...plotted]
      .sort((a, b) => b.complexity - a.complexity)
      .slice(0, OUTLIER_LABEL_COUNT);
    const byNcloc = [...plotted].sort((a, b) => b.ncloc - a.ncloc).slice(0, OUTLIER_LABEL_COUNT);
    return new Set(
      [...byComplexity, ...byNcloc]
        .slice(0, MAX_LABELLED_POINTS)
        .map((point) => point.key)
    );
  }, [plotted]);

  const medianNcloc = useMemo(() => median(plotted.map((point) => point.ncloc)), [plotted]);
  const medianComplexity = useMemo(
    () => median(plotted.map((point) => point.complexity)),
    [plotted]
  );

  function handlePointClick(point?: SonarqubeComponentChartData): void {
    if (!point) {
      return;
    }
    const url = urlBuilder.getSonarqubeComponentUrl(point.key);
    if (url === '#') {
      return;
    }
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) {
      opened.opener = null;
    }
  }

  function renderOutlierLabel(props: LabelProps): ReactElement | null {
    const { x, y, index } = props;
    if (typeof x !== 'number' || typeof y !== 'number' || typeof index !== 'number') {
      return null;
    }
    const point = plotted[index];
    if (!point || !labelledKeys.has(point.key)) {
      return null;
    }
    return (
      <text x={x} y={y} dx={-6} dy={-8} textAnchor="end" fill="#374151" fontSize={10}>
        {truncateName(point.name || point.key)}
      </text>
    );
  }

  const caption =
    plotted.length < fileComponents.length
      ? `Showing ${plotted.length} of ${fileComponents.length} files with the highest complexity.`
      : `${plotted.length} files plotted.`;

  return (
    <Card className="print:break-inside-avoid">
      <CardHeader>
        <div className="flex items-center gap-2">
          <CardTitle>Complexity Hotspots</CardTitle>
          <TargetInfo metric="sq-complexity" />
        </div>
        <p className="mt-2 text-sm text-gray-600">
          Each bubble is a file: X is non-commented lines of code (NLOC) and Y is cyclomatic
          complexity, while bubble size also follows NLOC. Files in the upper-right are the largest
          and most complex, so they are the best refactoring candidates. Dashed lines mark the median
          NLOC and median complexity of the plotted files, and only outliers are labelled. Click a
          bubble to open the file in SonarQube. The severity bands are heuristics for prioritisation,
          not a SonarQube rating.
        </p>
      </CardHeader>
      <CardContent>
        {plotted.length === 0 ? (
          <p>No component data available.</p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={420}>
              <ScatterChart margin={{ top: 24, right: 32, bottom: 32, left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="ncloc"
                  name="NLOC"
                  label={{ value: 'NLOC', position: 'insideBottom', offset: -12 }}
                />
                <YAxis
                  type="number"
                  dataKey="complexity"
                  name="Complexity"
                  label={{ value: 'Complexity', angle: -90, position: 'insideLeft' }}
                />
                <ZAxis type="number" dataKey="ncloc" range={[60, 500]} />
                <Tooltip content={<HotspotTooltip />} />
                <ReferenceLine
                  x={medianNcloc}
                  stroke="#9ca3af"
                  strokeDasharray="4 4"
                />
                <ReferenceLine
                  y={medianComplexity}
                  stroke="#9ca3af"
                  strokeDasharray="4 4"
                />
                <Scatter
                  data={plotted}
                  onClick={(entry) => handlePointClick(entry.payload)}
                  style={{ cursor: 'pointer' }}
                >
                  {plotted.map((point) => (
                    <Cell key={point.key} fill={severityColor(point.complexity)} />
                  ))}
                  <LabelList dataKey="name" content={renderOutlierLabel} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
            <p className="mt-2 text-xs text-gray-500">{caption}</p>
            <p className="mt-1 text-xs text-gray-500">
              Click a bubble to open the file in SonarQube.
            </p>
            <ul
              className="mt-3 flex flex-wrap items-center gap-4 text-xs text-gray-600"
              aria-label="Complexity severity legend"
            >
              {SEVERITY_BANDS.map((band) => (
                <li key={band.label} className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: band.color }}
                  />
                  <span>{band.label}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
