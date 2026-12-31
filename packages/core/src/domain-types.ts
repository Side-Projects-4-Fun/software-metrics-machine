export interface Commit {
  author: string;
  msg: string;
  hash: string;
  timestamp: string | Date;
  email?: string;
  subject?: string;
  coAuthors?: string[];
  files?: CodeChange[];
}

export interface CodeChange {
  path: string;
  additions: number;
  deletions: number;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
}

export interface PairingIndexResult {
  pairingIndexPercentage: number;
  totalAnalyzedCommits: number;
  pairedCommits: number;
  topPairings?: PairingAuthorsStat[];
  latestPairedCommits?: PairedCommitSummary[];
}

export interface PairingAuthorsStat {
  author: string;
  coAuthor: string;
  pairedCommits: number;
}

export interface PairedCommitSummary {
  hash: string;
  author: string;
  coAuthors: string[];
  timestamp: string;
  subject: string;
}

export interface TraverserResult {
  totalAnalyzedCommits: number;
  pairedCommits: number;
  commits: Commit[];
}

export type IssueProvider = 'jira' | 'github' | 'jira-csv';

export interface Issue {
  id: string;
  key?: string;
  title: string;
  description?: string;
  status: string;
  assignee?: string;
  author?: string;
  createdAt: string;
  labels?: string[];
  storyPoints?: number | string;
  provider?: IssueProvider;
  url?: string;
  updatedAt?: string;
  closedAt?: string;
}

export interface IssueComment {
  id: string;
  issueKey: string;
  author?: string;
  body: string;
  createdAt: string;
  updatedAt?: string;
  url?: string;
  provider?: IssueProvider;
}
