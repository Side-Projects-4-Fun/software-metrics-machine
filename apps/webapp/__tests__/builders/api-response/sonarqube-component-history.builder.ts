import type {
  SonarqubeComponentMeasure,
  SonarqubeComponentTreeHistoryEntry,
} from '@/server/api/sonarqube';

export class SonarqubeComponentTreeHistoryEntryBuilder {
  private data: SonarqubeComponentTreeHistoryEntry = {
    fetchedAt: '2026-01-01T00:00:00.000Z',
    data: [],
  };

  withFetchedAt(fetchedAt: string): this {
    this.data = { ...this.data, fetchedAt };
    return this;
  }

  withData(data: SonarqubeComponentMeasure[]): this {
    this.data = { ...this.data, data };
    return this;
  }

  build(): SonarqubeComponentTreeHistoryEntry {
    return { ...this.data, data: [...this.data.data] };
  }
}
