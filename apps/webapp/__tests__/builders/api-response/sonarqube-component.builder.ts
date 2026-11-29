import type { SonarqubeComponentChartData } from '@/components/charts/sonarqube/types';

export class SonarqubeComponentBuilder {
  private data: SonarqubeComponentChartData = {
    key: 'src/index.ts',
    name: 'index.ts',
    type: 'FIL',
    qualifier: 'FIL',
    complexity: 5,
    cognitiveComplexity: 3,
    ncloc: 100,
    coverage: 80,
    maintainabilityRating: 1,
  };

  withKey(key: string): this {
    this.data = { ...this.data, key };
    return this;
  }

  withName(name: string): this {
    this.data = { ...this.data, name };
    return this;
  }

  withType(type: string): this {
    this.data = { ...this.data, type };
    return this;
  }

  withComplexity(complexity: number): this {
    this.data = { ...this.data, complexity };
    return this;
  }

  withCognitiveComplexity(cognitiveComplexity: number): this {
    this.data = { ...this.data, cognitiveComplexity };
    return this;
  }

  withNcloc(ncloc: number): this {
    this.data = { ...this.data, ncloc };
    return this;
  }

  withCoverage(coverage: number): this {
    this.data = { ...this.data, coverage };
    return this;
  }

  withMaintainabilityRating(maintainabilityRating: number): this {
    this.data = { ...this.data, maintainabilityRating };
    return this;
  }

  build(): SonarqubeComponentChartData {
    return { ...this.data };
  }
}
