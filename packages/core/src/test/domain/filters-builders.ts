import {
  defaultFilters,
  type DashboardFilters,
  type DashboardSection,
  type SavedFilterEntry,
} from '../../domain/filters/saved-filter-entry';

export class SavedFilterEntryBuilder {
  private entry: SavedFilterEntry = {
    id: 'filter-1',
    name: 'Test Filter',
    section: 'pipelines',
    filters: defaultFilters,
    repository: 'org/repo',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  withId(id: string): this {
    this.entry.id = id;
    return this;
  }

  withName(name: string): this {
    this.entry.name = name;
    return this;
  }

  withSection(section: DashboardSection): this {
    this.entry.section = section;
    return this;
  }

  withFilters(filters: DashboardFilters): this {
    this.entry.filters = filters;
    return this;
  }

  withRepository(repository: string): this {
    this.entry.repository = repository;
    return this;
  }

  withCreatedAt(createdAt: string): this {
    this.entry.createdAt = createdAt;
    return this;
  }

  build(): SavedFilterEntry {
    return structuredClone(this.entry);
  }
}
