import type { Logger } from '@smmachine/utils';
import type { SonarqubeComponentMeasure } from '../../../providers/sonarqube/types';
import type { SonarqubeRepository } from '../../../providers/sonarqube/repositories/sonarqube-repository';

export interface QualityFilters {
  metrics?: string[];
  startDate?: string;
  endDate?: string;
  component?: string;
  depth?: number;
  forceRefresh?: boolean;
  incrementalUpdate?: boolean;
}

export class SonarQubeService {
  constructor(
    private sonarqubeRepository: SonarqubeRepository,
    private logger: Logger
  ) {}

  async getQualityMetrics(
    filters?: QualityFilters | string[]
  ): Promise<SonarqubeComponentMeasure | null> {
    void filters;
    this.logger.info('Fetching SonarQube quality metrics...');
    try {
      return await this.sonarqubeRepository.loadAll();
    } catch (error) {
      this.logger.error('Error fetching SonarQube metrics:', error);
      throw error;
    }
  }
}
