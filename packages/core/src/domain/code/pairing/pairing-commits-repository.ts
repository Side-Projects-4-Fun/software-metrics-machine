import type { Commit } from '../../../domain-types';

export type PairingCommitQuery = {
  startBoundary?: string;
  endBoundary?: string;
  selectedAuthors?: string[];
  excludedAuthors?: string[];
};

export interface PairingCommitsRepository {
  iterateCommits(query?: PairingCommitQuery): AsyncIterable<Commit>;
}
