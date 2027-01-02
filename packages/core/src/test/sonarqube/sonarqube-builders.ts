import type {
  CodeMetric,
  SonarqubeComponent,
  SonarqubeComponentMeasure,
  SonarqubeComponentTreeMeasure,
} from '../../providers/sonarqube/types';

export class SonarqubeComponentBuilder {
  private data: SonarqubeComponent = {
    metric: 'coverage',
    value: '80.0',
    bestValue: false,
  };

  withMetric(metric: string): this {
    this.data.metric = metric;
    return this;
  }

  withValue(value: string | number): this {
    if (typeof value === 'number') {
      Object.defineProperty(this.data, 'value', {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      return this;
    }

    this.data.value = value;
    return this;
  }

  withBestValue(bestValue: boolean): this {
    this.data.bestValue = bestValue;
    return this;
  }

  build(): SonarqubeComponent {
    return { ...this.data };
  }
}

export class SonarqubeComponentMeasureBuilder {
  private data: SonarqubeComponentMeasure = {
    id: '1',
    key: 'my-project',
    name: 'My Project',
    measures: [new SonarqubeComponentBuilder().build()],
  };

  withId(id: string): this {
    this.data.id = id;
    return this;
  }

  withKey(key: string): this {
    this.data.key = key;
    return this;
  }

  withName(name: string): this {
    this.data.name = name;
    return this;
  }

  withMeasures(measures: SonarqubeComponent[]): this {
    this.data.measures = measures;
    return this;
  }

  build(): SonarqubeComponentMeasure {
    return structuredClone(this.data);
  }
}

export class SonarqubeComponentTreeMeasureBuilder {
  private data: SonarqubeComponentTreeMeasure = {
    key: 'my-project:src/foo.ts',
    name: 'foo.ts',
    qualifier: 'FIL',
    measures: [],
  };

  withKey(key: string): this {
    this.data.key = key;
    return this;
  }

  withName(name: string): this {
    this.data.name = name;
    return this;
  }

  withMeasures(measures: CodeMetric[]): this {
    this.data.measures = measures;
    return this;
  }

  build(): SonarqubeComponentTreeMeasure {
    return structuredClone(this.data);
  }
}

export class CodeMetricBuilder {
  private data: CodeMetric = {
    key: 'coverage_2026-05-01',
    name: 'coverage on 2026-05-01',
    metric: 'coverage',
    value: '80.0',
    formatter: 'PERCENT',
    timestamp: '2026-05-01T00:00:00.000Z',
  };

  withKey(key: string): this {
    this.data.key = key;
    return this;
  }

  withName(name: string): this {
    this.data.name = name;
    return this;
  }

  withMetric(metric: string): this {
    this.data.metric = metric;
    return this;
  }

  withValue(value: string | number): this {
    this.data.value = value;
    return this;
  }

  withFormatter(formatter: string): this {
    this.data.formatter = formatter;
    return this;
  }

  withTimestamp(timestamp: string): this {
    this.data.timestamp = timestamp;
    return this;
  }

  build(): CodeMetric {
    return { ...this.data };
  }
}
