import type { Logger } from '@smmachine/utils';
import type { TimeZoneProvider } from '../../../infrastructure';
import type {
  Commit,
  PairingIndexResult,
  PairedCommitSummary,
  PairingAuthorsStat,
} from '../../../domain-types';
import type { PairingCommitsRepository } from './pairing-commits-repository';

const MAX_LATEST_PAIRED_COMMITS = 20;

export interface PairingIndexService {
  getPairingIndex(options?: {
    selectedAuthors?: string[];
    startDate?: string;
    endDate?: string;
    includeAuthors?: string;
    excludeAuthors?: string;
    minShared?: number;
  }): Promise<PairingIndexResult>;
}

export class PairingService implements PairingIndexService {
  private tz: TimeZoneProvider;

  constructor(
    private commitsRepository: PairingCommitsRepository,
    timeZoneProvider: TimeZoneProvider,
    private logger: Logger
  ) {
    this.tz = timeZoneProvider;
  }

  async getPairingIndex(options?: {
    selectedAuthors?: string[];
    startDate?: string;
    endDate?: string;
    includeAuthors?: string;
    excludeAuthors?: string;
    minShared?: number;
  }): Promise<PairingIndexResult> {
    let selectedAuthors = options?.selectedAuthors || [];
    const startDate = options?.startDate;
    const endDate = options?.endDate;
    const includeAuthorsStr = options?.includeAuthors;
    const excludeAuthorsStr = options?.excludeAuthors;
    const minShared = options?.minShared ?? 0;

    if (includeAuthorsStr) {
      const parsed = includeAuthorsStr
        .split(',')
        .map((author) => author.trim())
        .filter((author) => author.length > 0);
      selectedAuthors = [...selectedAuthors, ...parsed];
    }

    let excludedList: Set<string> = new Set();
    if (excludeAuthorsStr) {
      excludedList = new Set(
        excludeAuthorsStr
          .split(',')
          .map((author) => author.trim().toLowerCase())
          .filter((author) => author.length > 0)
      );
    }

    if (selectedAuthors.length > 0) {
      this.logger.info(`Filtering commits to authors: ${selectedAuthors.join(', ')}`);
    }

    const startBoundary = startDate
      ? this.tz.getStartOfDayBoundary(startDate).toISOString()
      : undefined;
    const endBoundary = endDate ? this.tz.getEndOfDayBoundary(endDate).toISOString() : undefined;

    const pairs = new Map<string, PairingAuthorsStat>();
    const latestPairedCommits: PairedCommitSummary[] = [];
    let totalCommits = 0;
    let pairedCommits = 0;

    for await (const commit of this.commitsRepository.iterateCommits({
      startBoundary,
      endBoundary,
      selectedAuthors,
      excludedAuthors: Array.from(excludedList),
    })) {
      totalCommits += 1;

      if (!Array.isArray(commit.coAuthors) || commit.coAuthors.length === 0) {
        continue;
      }

      pairedCommits += 1;
      this.addPairingPairs(pairs, commit);
      this.addLatestPairedCommit(latestPairedCommits, commit);
    }

    this.logger.info(`Total commits analyzed: ${totalCommits}`);
    this.logger.info(`Total commits with co-authors: ${pairedCommits}`);

    if (totalCommits === 0) {
      return {
        pairingIndexPercentage: 0.0,
        totalAnalyzedCommits: 0,
        pairedCommits: 0,
      };
    }

    const index = (pairedCommits / totalCommits) * 100;
    const pairingIndex = Math.round(index * 100) / 100;
    const topPairings = this.buildTopPairings(pairs, minShared);

    return {
      pairingIndexPercentage: pairingIndex,
      totalAnalyzedCommits: totalCommits,
      pairedCommits,
      topPairings,
      latestPairedCommits,
    };
  }

  private addPairingPairs(pairs: Map<string, PairingAuthorsStat>, commit: Commit): void {
    const primaryAuthor = commit.author.trim();
    if (!primaryAuthor) {
      return;
    }

    for (const coAuthorRaw of commit.coAuthors || []) {
      const coAuthor = coAuthorRaw.trim();
      if (!coAuthor) {
        continue;
      }

      const normalizedPair = [primaryAuthor, coAuthor].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      );

      if (normalizedPair[0].toLowerCase() === normalizedPair[1].toLowerCase()) {
        continue;
      }

      const key = `${normalizedPair[0].toLowerCase()}::${normalizedPair[1].toLowerCase()}`;
      const existing = pairs.get(key);

      if (existing) {
        existing.pairedCommits += 1;
      } else {
        pairs.set(key, {
          author: normalizedPair[0],
          coAuthor: normalizedPair[1],
          pairedCommits: 1,
        });
      }
    }
  }

  private buildTopPairings(
    pairs: Map<string, PairingAuthorsStat>,
    minShared: number
  ): PairingAuthorsStat[] {
    return Array.from(pairs.values())
      .filter((pair) => pair.pairedCommits >= minShared)
      .sort((a, b) => {
        if (b.pairedCommits !== a.pairedCommits) {
          return b.pairedCommits - a.pairedCommits;
        }

        if (a.author !== b.author) {
          return a.author.localeCompare(b.author);
        }

        return a.coAuthor.localeCompare(b.coAuthor);
      });
  }

  private addLatestPairedCommit(latestPairedCommits: PairedCommitSummary[], commit: Commit): void {
    const timestamp =
      commit.timestamp instanceof Date ? commit.timestamp.toISOString() : String(commit.timestamp);
    const entry: PairedCommitSummary = {
      hash: commit.hash,
      author: commit.author,
      coAuthors: commit.coAuthors || [],
      timestamp,
      subject: commit.subject || commit.msg || '',
    };
    const commitTimestamp = new Date(commit.timestamp).getTime();
    let insertIndex = latestPairedCommits.length;

    for (let index = 0; index < latestPairedCommits.length; index += 1) {
      const existingTimestamp = new Date(latestPairedCommits[index].timestamp).getTime();
      if (commitTimestamp > existingTimestamp) {
        insertIndex = index;
        break;
      }
    }

    if (insertIndex >= MAX_LATEST_PAIRED_COMMITS) {
      return;
    }

    latestPairedCommits.splice(insertIndex, 0, entry);
    if (latestPairedCommits.length > MAX_LATEST_PAIRED_COMMITS) {
      latestPairedCommits.pop();
    }
  }
}
