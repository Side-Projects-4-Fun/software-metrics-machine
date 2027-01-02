import type { SonarqubeMeasuresClient } from '../../providers/sonarqube';

export class SonarqubeMeasuresClientBuilder {
  build(): SonarqubeMeasuresClient {
    return {
      fetchComponentMeasures: async () => ({
        id: '1',
        key: 'my-project',
        name: 'My Project',
        measures: [],
      }),
      fetchHistoricalMeasures: async () => [],
      fetchComponentTree: async () => [],
    };
  }
}
