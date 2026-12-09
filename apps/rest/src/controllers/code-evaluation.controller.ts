import { Controller, Get, Inject, Logger, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { CodeDashboardData, CodeEvaluation } from '@smmachine/core';
import {
  BigOService,
  CodeEvaluationService,
  CodeMetricsRepository,
  HttpSonarqubeMeasuresClient,
} from '@smmachine/core';
import { PairingService } from '@smmachine/core/domain/code/pairing/pairing-service';

@ApiTags('Code Evaluation')
@Controller()
export class CodeEvaluationController {
  private readonly evaluationService = new CodeEvaluationService();
  private readonly logger = new Logger(CodeEvaluationController.name);

  constructor(
    private readonly pairingService: PairingService,
    @Inject('CodeMetricsRepository')
    private readonly codemaat: CodeMetricsRepository,
    private readonly bigOService: BigOService,
    private readonly sonarqubeClient: HttpSonarqubeMeasuresClient
  ) {}

  @Get('/code/evaluate')
  async evaluate(
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
    @Query('ignore_files') ignoreFiles?: string,
    @Query('include_only') includeOnly?: string,
    @Query('top') top?: number,
    @Query('authors') authors?: string
  ): Promise<CodeEvaluation> {
    const filterOptions = {
      ignorePatterns: ignoreFiles,
      includePatterns: includeOnly,
      top,
    };

    const [
      entityChurn,
      coupling,
      entityEffort,
      churnResult,
      entityOwnership,
      pairing,
      bigOFiles,
      sonarqubeComponents,
    ] = await Promise.all([
      this.codemaat.getEntityChurn(filterOptions),
      this.codemaat.getFileCoupling({
        ...filterOptions,
        sortBy: 'degree' as const,
      }),
      this.codemaat.getEntityEffort(filterOptions),
      this.codemaat.getCodeChurn({ startDate, endDate }),
      this.codemaat.getEntityOwnership({
        ...filterOptions,
        authors,
      }),
      this.pairingService
        .getPairingIndex({
          startDate,
          endDate,
          includeAuthors: authors,
        })
        .catch((error: unknown) => {
          this.logger.warn(
            `Failed to get pairing index: ${error instanceof Error ? error.message : String(error)}`
          );
          return null;
        }),
      this.bigOService
        .listFiles({
          ignorePatterns: ignoreFiles,
          includePatterns: includeOnly,
          limit: top ? Number(top) : 200,
        })
        .catch((error: unknown) => {
          this.logger.warn(
            `Failed to list Big O files: ${error instanceof Error ? error.message : String(error)}`
          );
          return [];
        }),
      this.sonarqubeClient
        .fetchComponentTree({
          metrics: ['complexity', 'coverage'],
          depth: -1,
        })
        .catch((error: unknown) => {
          this.logger.warn(
            `Failed to fetch SonarQube component tree: ${error instanceof Error ? error.message : String(error)}`
          );
          return [];
        }),
    ]);

    const crapMetrics = this.evaluationService.listCrapMetrics(sonarqubeComponents);

    const dashboardData: CodeDashboardData = {
      entityChurn: Array.isArray(entityChurn) ? entityChurn : [],
      coupling: Array.isArray(coupling) ? coupling : [],
      entityEffort: Array.isArray(entityEffort) ? entityEffort : [],
      codeChurn: churnResult && Array.isArray(churnResult.data) ? churnResult.data : [],
      entityOwnership: Array.isArray(entityOwnership) ? entityOwnership : [],
      pairing: {
        pairingIndexPercentage: pairing?.pairingIndexPercentage ?? 0,
        totalAnalyzedCommits: pairing?.totalAnalyzedCommits ?? 0,
        pairedCommits: pairing?.pairedCommits ?? 0,
        topPairs: (pairing?.topPairings || []).map((p) => ({
          author: p.author,
          coAuthor: p.coAuthor,
          pairedCommits: p.pairedCommits,
        })),
      },
      bigOFiles: Array.isArray(bigOFiles) ? bigOFiles : [],
      crapMetrics,
    };

    return this.evaluationService.evaluate(dashboardData);
  }
}
