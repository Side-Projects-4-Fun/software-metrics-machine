import { vi, type Mock } from 'vitest';
import type {
  CodeMaatEntityFilterOptions,
  CodeMetricsRepository,
  EntityOwnershipRecord,
} from '@smmachine/core';

type EntityOwnershipResult = string[] | EntityOwnershipRecord[];
type EntityOwnershipMockFn = (
  options?: CodeMaatEntityFilterOptions
) => Promise<EntityOwnershipResult>;

export function createEntityOwnershipMock(): {
  fn: CodeMetricsRepository['getEntityOwnership'];
  mock: Mock<EntityOwnershipMockFn>;
} {
  const mock = vi.fn<EntityOwnershipMockFn>();

  function entityOwnership(
    options: CodeMaatEntityFilterOptions & { select: 'authors' }
  ): Promise<string[]>;
  function entityOwnership(options?: CodeMaatEntityFilterOptions): Promise<EntityOwnershipRecord[]>;
  function entityOwnership(options?: CodeMaatEntityFilterOptions): Promise<EntityOwnershipResult> {
    return mock(options);
  }

  return { fn: entityOwnership, mock };
}
