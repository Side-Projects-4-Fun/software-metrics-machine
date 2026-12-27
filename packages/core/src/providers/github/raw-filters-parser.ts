export class RawFiltersParser {
  parse(rawFilters?: unknown): Record<string, string> {
    const normalizedRawFilters = this.normalizeRawFilters(rawFilters);
    if (!normalizedRawFilters) {
      return {};
    }

    return this.splitEntries(normalizedRawFilters).reduce<Record<string, string>>(
      (filters, entry) => {
        const trimmedEntry = entry.trim();
        if (!trimmedEntry) {
          return filters;
        }

        const separatorIndex = trimmedEntry.indexOf('=');
        if (separatorIndex <= 0) {
          return filters;
        }

        const key = trimmedEntry.slice(0, separatorIndex).trim();
        const value = trimmedEntry.slice(separatorIndex + 1).trim();
        if (!key || !value) {
          return filters;
        }

        filters[key] = value;
        return filters;
      },
      {}
    );
  }

  private normalizeRawFilters(rawFilters: unknown): string | undefined {
    if (typeof rawFilters !== 'string' || rawFilters.length === 0) {
      return undefined;
    }

    return rawFilters;
  }

  private splitEntries(rawFilters: string): string[] {
    if (rawFilters.includes('|')) {
      return rawFilters.split('|');
    }

    return rawFilters.split(/,(?=[^,|=]+=)/);
  }
}
