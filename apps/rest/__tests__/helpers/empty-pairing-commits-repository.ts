import type { PairingCommitsRepository } from '@smmachine/core';

export function createEmptyPairingCommitsRepository(): PairingCommitsRepository {
  return {
    iterateCommits: async function* () {},
  };
}
