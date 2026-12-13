export type DescriptionQualityGrade = 'excellent' | 'good' | 'fair' | 'poor' | 'missing';

export type DescriptionSignalId =
  | 'description'
  | 'length'
  | 'sections'
  | 'lists'
  | 'testing'
  | 'issue_reference'
  | 'links'
  | 'code_or_screenshots';

export interface DescriptionSignalDefinition {
  id: DescriptionSignalId;
  label: string;
  weight: number;
}

export interface DescriptionSignal extends DescriptionSignalDefinition {
  present: boolean;
  score: number;
}

export const DESCRIPTION_SIGNAL_DEFINITIONS: readonly DescriptionSignalDefinition[] = [
  { id: 'description', label: 'Description present', weight: 5 },
  { id: 'length', label: 'Detailed description', weight: 25 },
  { id: 'sections', label: 'Headings or sections', weight: 10 },
  { id: 'lists', label: 'Bullet or numbered lists', weight: 10 },
  { id: 'testing', label: 'Testing evidence', weight: 20 },
  { id: 'issue_reference', label: 'Linked issue reference', weight: 10 },
  { id: 'links', label: 'Supporting links', weight: 5 },
  { id: 'code_or_screenshots', label: 'Code blocks or screenshots', weight: 15 },
];

export interface ChangeRequestDescriptionAssessment {
  id: number;
  number: number;
  title: string;
  author: string;
  url: string;
  score: number;
  grade: DescriptionQualityGrade;
  wordCount: number;
  characterCount: number;
  signals: DescriptionSignal[];
  missingSignals: DescriptionSignalId[];
}

export interface DescriptionSignalCoverage {
  id: DescriptionSignalId;
  label: string;
  weight: number;
  withSignal: number;
  withoutSignal: number;
  coverage: number;
}

export interface ChangeRequestDescriptionAuthorSummary {
  author: string;
  changeRequests: number;
  averageScore: number;
  missingDescriptions: number;
  lowQuality: number;
}

export interface DescriptionQualityGradeDistribution {
  excellent: number;
  good: number;
  fair: number;
  poor: number;
  missing: number;
}

export interface ChangeRequestDescriptionQuality {
  totalChangeRequests: number;
  withDescription: number;
  missingDescription: number;
  averageScore: number;
  medianScore: number;
  averageScoreWithDescription: number;
  gradeDistribution: DescriptionQualityGradeDistribution;
  signalCoverage: DescriptionSignalCoverage[];
  byAuthor: ChangeRequestDescriptionAuthorSummary[];
  lowestScoring: ChangeRequestDescriptionAssessment[];
  highestScoring: ChangeRequestDescriptionAssessment[];
}
