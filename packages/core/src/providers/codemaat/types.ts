export interface CodeChurn {
  date: string;
  added: number;
  deleted: number;
  commits: number;
}

export interface CodeChurnResult {
  data: CodeChurn[];
  startDate?: string;
  endDate?: string;
}

export interface FileCoupling {
  entity: string;
  coupled: string;
  degree: number;
  averageRevs: number;
}

export interface LayeredCoupling {
  entity: string;
  coupled: string;
  degree: number;
  averageRevs: number;
}

export interface CodemaatAnalysisResult {
  churn?: CodeChurnResult;
  coupling?: FileCoupling[];
  layeredCoupling?: LayeredCoupling[];
  entityChurn?: Array<Record<string, unknown>>;
  entityEffort?: Array<{ entity: string; 'total-revs': number }>;
  entityOwnership?: Array<{ entity: string; author: string; added: number; deleted: number }>;
}

export interface CodeMaatTimestampedEntry<Payload> {
  fetchedAt: string;
  data: Payload;
}

export type CodeMaatCodeChurnEntry = CodeMaatTimestampedEntry<CodeChurnResult>;

export type CodeMaatFileCouplingEntry = CodeMaatTimestampedEntry<FileCoupling[]>;

export type CodeMaatLayeredCouplingEntry = CodeMaatTimestampedEntry<LayeredCoupling[]>;

export type CodeMaatEntityChurnEntry = CodeMaatTimestampedEntry<
  Array<{ entity: string; added: number; deleted: number; commits: number }>
>;

export type CodeMaatEntityEffortEntry = CodeMaatTimestampedEntry<
  Array<{ entity: string; 'total-revs': number }>
>;

export type CodeMaatEntityOwnershipEntry = CodeMaatTimestampedEntry<
  Array<{ entity: string; author: string; added: number; deleted: number }>
>;
