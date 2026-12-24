import { ApiParams, fetchAPI } from './client';

export type BigOFileSummary = {
  filePath: string;
  fileName: string;
  classification: string;
  score: number;
  needsHelp: boolean;
};

export type BigOLineClassification = {
  lineNumber: number;
  content: string;
  classification: string;
  reason: string;
};

export type BigOFileAnalysis = BigOFileSummary & {
  content: string;
  lines: BigOLineClassification[];
};

export type CodeEvaluationSignal = {
  id: string;
  title: string;
  description: string;
  severity: 'critical' | 'warning' | 'good';
  category: string;
  metrics: Array<{ label: string; value: string }>;
};

export type AnalyzedTestSmell = {
  name: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
};

export type AnalyzedTest = {
  filePath: string;
  language: string;
  framework: string;
  suiteName: string;
  testName: string;
  startLine: number;
  endLine: number;
  smells: AnalyzedTestSmell[];
};

export type TestSmellsDetectionReport = {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{
    item: AnalyzedTest;
    evidence: { description: string; details?: Record<string, unknown> };
  }>;
  unmatched: AnalyzedTest[];
  summary?: {
    filesAnalyzed: number;
    failedFiles: number;
    testsAnalyzed: number;
    testsWithSmells: number;
    smellCount: number;
    smellsPerTest: number;
    smellCounts: Record<string, number>;
    topSmell?: string;
  };
};

export type ProductionFileTestMapping = {
  productionFile: string;
  testFiles: string[];
  testFileCount: number;
  isOneToOne: boolean;
};

export type OneToOneTestFilesDetectionReport = {
  detectorId: string;
  namespace: string;
  total: number;
  matchedCount: number;
  unmatchedCount: number;
  matchRate: number;
  matchPercent: number;
  matched: Array<{
    item: ProductionFileTestMapping;
    evidence: { description: string; details?: Record<string, unknown> };
  }>;
  unmatched: ProductionFileTestMapping[];
  summary?: {
    totalProductionFiles: number;
    totalTestFiles: number;
    oneToOnePairs: number;
    oneToOnePercent: number;
    productionFilesWithoutTests: number;
    productionFilesWithMultipleTests: number;
    orphanTestFileCount: number;
    orphanTestFiles: string[];
    testFilesPerProductionFile: number;
  };
};

export type CodeEvaluation = {
  generatedAt: string;
  signals: CodeEvaluationSignal[];
  summary: {
    totalChurn: number;
    linesAdded: number;
    linesDeleted: number;
    hotspots: number;
    avgPairingIndex: number;
    totalCouplingPairs: number;
    highComplexityFiles: number;
    topChurnFile?: string;
    mostCoupledPair?: string;
    dominantAuthor?: string;
  };
};

export const sourceCodeAPI = {
  pairingIndex: (params?: ApiParams) =>
    fetchAPI<{
      pairing_index_percentage: number;
      total_analyzed_commits: number;
      paired_commits: number;
      top_pairs?: Array<{ author: string; co_author: string; paired_commits: number }>;
      latest_paired_commits?: Array<{
        hash: string;
        author: string;
        co_authors: string[];
        timestamp: string;
        subject: string;
      }>;
    } | null>('/code/pairing-index', params),

  entityChurn: (params?: ApiParams) =>
    fetchAPI<Array<{ entity: string; added: number; deleted: number; commits: number }>>(
      '/code/entity-churn',
      params
    ),

  codeChurn: (params?: ApiParams) =>
    fetchAPI<Array<{ date: string; type: string; value: number }>>('/code/code-churn', params),

  coupling: (params?: ApiParams) =>
    fetchAPI<Array<{ entity: string; coupled: string; degree: number; averageRevs: number }>>(
      '/code/coupling',
      params
    ),

  layeredCoupling: (params?: ApiParams) =>
    fetchAPI<Array<{ entity: string; coupled: string; degree: number; averageRevs: number }>>(
      '/code/layered-coupling',
      params
    ),

  entityEffort: (params?: ApiParams) =>
    fetchAPI<Array<{ entity: string; 'total-revs': number }>>('/code/entity-effort', params),

  entityOwnership: (params?: ApiParams) =>
    fetchAPI<Array<{ entity: string; author: string; added: number; deleted: number }>>(
      '/code/entity-ownership',
      params
    ),

  getAuthors: () => fetchAPI<string[]>('/code/authors'),

  bigOFiles: (params?: ApiParams) => fetchAPI<BigOFileSummary[]>('/code/big-o', params),

  evaluate: (params?: ApiParams) => fetchAPI<CodeEvaluation | null>('/code/evaluate', params),

  testSmells: (params?: ApiParams) => fetchAPI<TestSmellsDetectionReport>('/code/detect', params),

  oneToOneTestFiles: (params?: ApiParams) =>
    fetchAPI<OneToOneTestFilesDetectionReport>('/code/detect', {
      ...params,
      detector: 'one-to-one-test-files',
    }),
};
