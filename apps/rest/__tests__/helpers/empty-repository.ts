import { vi } from 'vitest';
import type { Repository } from '@smmachine/core';

export function createEmptyRepository<Item>(): Repository<Item> {
  return {
    save: vi.fn<Repository<Item>['save']>().mockResolvedValue(undefined),
    saveAll: vi.fn<Repository<Item>['saveAll']>().mockResolvedValue(undefined),
    load: vi.fn<Repository<Item>['load']>().mockResolvedValue(null),
    loadAll: vi.fn<Repository<Item>['loadAll']>().mockResolvedValue([]),
    delete: vi.fn<Repository<Item>['delete']>().mockResolvedValue(undefined),
    exists: vi.fn<Repository<Item>['exists']>().mockResolvedValue(false),
  };
}
