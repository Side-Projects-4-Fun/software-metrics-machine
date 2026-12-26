import type { SmmCommand } from './smm-command';
import type { RunsByPeriod } from '@smmachine/core';
import {
  aggregateRunsByPeriod,
  formatTargetLabel,
  normalizeMetricMethod,
  parseMetricCleaningOptions,
  PipelineImplementation,
  PipelinesDetectorService,
  DefaultPipelinesService,
  type PipelineFilters,
  PipelineFactory,
} from '@smmachine/core';
import { formatDuration } from '@smmachine/utils';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';
import { DeploymentFrequencyService } from '@smmachine/core/domain/pipelines/services/deployment-frequency-service';
import { resolveSavedFilterOptions } from './helpers/filter-helper';
import { createOutlierPrinter } from './helpers/outliers';

function createPipelineDependencies(command: SmmCommand): ReturnType<
  typeof PipelineFactory.create
> & {
  pipelineService: DefaultPipelinesService;
  deploymentFrequencyService: DeploymentFrequencyService;
} {
  const config = command.getConfiguration();
  const logger = command.getLogger('PipelinesCommand');
  const timeZoneProvider = new TimeZoneProvider(config.timezone);
  const { pipelineRepository, workflowRepository, workflowJobRepository } = PipelineFactory.create(
    config,
    logger,
    timeZoneProvider
  );
  const pipelineService = new DefaultPipelinesService(
    pipelineRepository,
    config,
    logger,
    timeZoneProvider
  );
  const pipelineImplementation = new PipelineImplementation(
    pipelineRepository,
    config.getDeploymentFrequencyTargets(),
    logger,
    timeZoneProvider
  );
  const deploymentFrequency = new DeploymentFrequencyService(
    pipelineRepository,
    config.getDeploymentFrequencyTargets(),
    logger,
    timeZoneProvider
  );
  return {
    config,
    pipelineRepository,
    workflowRepository,
    workflowJobRepository,
    pipelineService,
    pipelineImplementation,
    deploymentFrequency,
  };
}

function buildPipelineFilters(options: {
  startDate?: string;
  endDate?: string;
  workflow?: string;
  job?: string;
  rawFilters?: string;
  weekends?: string;
  outlierMode?: string;
  method?: string;
}): PipelineFilters {
  return {
    startDate: options.startDate,
    endDate: options.endDate,
    workflowPath: options.workflow,
    jobName: options.job,
    rawFilters: options.rawFilters,
    method: normalizeMetricMethod(options.method),
    cleaning: parseMetricCleaningOptions({
      weekends: options.weekends,
      outlierMode: options.outlierMode,
    }),
  };
}

type CliOutlier = {
  value: number;
  timestamp: string;
  lowerBound: number;
  upperBound: number;
  item?: {
    runId?: string;
    workflowName?: string;
    jobName?: string;
    stepName?: string;
  };
};

function formatOutlierLine(outlier: CliOutlier): string {
  const item = outlier.item;
  const identity = item
    ? [item.workflowName, item.jobName, item.stepName, item.runId ? `run ${item.runId}` : undefined]
        .filter(Boolean)
        .join(' | ')
    : 'unknown item';
  return `    - ${identity}: ${outlier.value.toFixed(2)} (${outlier.timestamp}, bounds ${outlier.lowerBound.toFixed(2)} - ${outlier.upperBound.toFixed(2)})`;
}

export function createPipelinesCommands(program: SmmCommand): void {
  const pipelinesGroup = program
    .subcommand('pipelines')
    .description('Pipeline/workflow operations');
  const screen = program.getScreen();
  const printOutliers = createOutlierPrinter<CliOutlier>(screen, formatOutlierLine);

  pipelinesGroup
    .subcommand('fetch')
    .description('Fetch pipeline runs from the configured Git provider')
    .option('--force', 'Force re-fetching pipelines even if already fetched', false)
    .option(
      '--update',
      'Incrementally update pipelines — fetch only newer items and merge with existing cache'
    )
    .option('--start-date <date>', 'Filter runs created on or after this date (ISO 8601)')
    .option('--end-date <date>', 'Filter runs created on or before this date (ISO 8601)')
    .option('--raw-filters <filters>', 'Raw filters (e.g., status=success,branch=main)')
    .option('--by-day', 'Fetch workflows day by day instead of all at once', false)
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        screen.printLine('🔄 Fetching pipeline runs from the configured Git provider...');
        const { workflowRepository } = createPipelineDependencies(command);

        await workflowRepository.fetchPipelines({
          forceRefresh: options.force,
          startDate: options.startDate,
          endDate: options.endDate,
          rawFilters: options.rawFilters,
          byDay: options.byDay,
          incrementalUpdate: options.update,
        });

        screen.printLine('✅ Fetch pipeline data has been completed and stored on disk');
      } catch (error) {
        logger.error('Failed to fetch pipeline runs', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('fetch-jobs')
    .description('Fetch pipeline jobs from the configured Git provider')
    .option('--force', 'Force re-fetching jobs even if already fetched')
    .option(
      '--update',
      'Incrementally update jobs — fetch only newer items and merge with existing cache'
    )
    .option('--run-start-date <date>', 'Filter pipelines created on or after this date')
    .option('--run-end-date <date>', 'Filter pipelines created on or before this date')
    .option('--raw-filters <filters>', 'Raw filters (e.g., status=success,branch=main)')
    .option('--by-day', 'Fetch jobs day by day instead of all at once', false)
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        screen.printLine('🔄 Fetching pipeline jobs from the configured Git provider...');
        const { workflowJobRepository } = createPipelineDependencies(command);

        await workflowJobRepository.fetchJobs({
          forceRefresh: options.force,
          startDate: options.runStartDate,
          endDate: options.runEndDate,
          rawFilters: options.rawFilters,
          byDay: options.byDay,
          incrementalUpdate: options.update,
        });

        screen.printLine('✅ Fetch pipeline jobs has been completed and stored on disk');
      } catch (error) {
        logger.error('Failed to fetch pipeline jobs', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('summary')
    .description('Display a summary of pipeline runs')
    .option('--max-workflows <number>', 'Maximum number of workflows to list', '10')
    .option('--start-date <date>', 'Start date (inclusive) in YYYY-MM-DD')
    .option('--end-date <date>', 'End date (inclusive) in YYYY-MM-DD')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option(
      '--weekends <mode>',
      'Weekend handling for averages: include, exclude, or weekends_only',
      'include'
    )
    .option(
      '--outlier-mode <mode>',
      'Outlier handling for averages: include, flag, or exclude',
      'include'
    )
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine('📊 Generating pipeline summary...');
        const { pipelineImplementation } = createPipelineDependencies(command);

        const { summary } = await pipelineImplementation.dashboard(buildPipelineFilters(merged));

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(summary, null, 2));
        } else {
          screen.heading('Pipeline Summary');
          screen.keyValue('Total Runs', summary.total_runs);
          screen.keyValue('Successful Runs', summary.successful_runs);
          screen.keyValue('Failed Runs', summary.failed_runs);
          screen.keyValue('Success Rate', `${summary.success_rate.toFixed(1)}%`);
          screen.keyValue('Average Duration', formatDuration(summary.value, 'minutes'));
        }
      } catch (error) {
        logger.error('Failed to generate pipeline summary', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('by-status')
    .description('View pipeline runs grouped by status')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine('📊 Analyzing pipelines by status...');
        const { pipelineService } = createPipelineDependencies(command);

        const rows = await pipelineService.getRunsByStatus(buildPipelineFilters(merged));

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(rows, null, 2));
        } else {
          screen.heading('Pipelines by Status');
          rows.forEach((row) => {
            screen.printLine(`${row.status}: ${row.count}`);
          });
        }
      } catch (error) {
        logger.error('Failed to analyze pipelines by status', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('runs-duration')
    .description('View pipeline run durations')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--workflow <name>', 'Filter by workflow name')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option(
      '--method <method>',
      'Statistical method: average, median, p75, p90, p95, min, max',
      'average'
    )
    .option(
      '--weekends <mode>',
      'Weekend handling for averages: include, exclude, or weekends_only',
      'include'
    )
    .option(
      '--outlier-mode <mode>',
      'Outlier handling for averages: include, flag, or exclude',
      'include'
    )
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      const metricMethod = normalizeMetricMethod(options.method);
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine(`⏱️  Analyzing pipeline run durations (${metricMethod})...`);
        const { pipelineImplementation } = createPipelineDependencies(command);

        const { runs_duration } = await pipelineImplementation.dashboard(
          buildPipelineFilters(merged)
        );

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(runs_duration, null, 2));
        } else {
          screen.printLine(`\n=== ${metricMethod.toUpperCase()} Pipeline Run Durations ===\n`);
          runs_duration.forEach((item) => {
            screen.printLine(`Workflow: ${item.workflow}`);
            screen.printLine(`Total Runs: ${item.total_runs}`);
            screen.printLine(
              `${metricMethod.charAt(0).toUpperCase() + metricMethod.slice(1)} Duration: ${formatDuration(item.value, 'minutes')}`
            );
            screen.printLine(`Min Duration: ${formatDuration(item.min_duration, 'minutes')}`);
            screen.printLine(`Max Duration: ${formatDuration(item.max_duration, 'minutes')}`);
            printOutliers(item.outliers);
            screen.printLine('');
          });
        }
      } catch (error) {
        logger.error('Failed to analyze pipeline run durations', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('runs-by')
    .description('View pipeline runs by time period')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--period <period>', 'Time period (day|week|month)', 'week')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine('📈 Analyzing pipeline runs by time period...');
        const { pipelineImplementation } = createPipelineDependencies(command);

        const filters = buildPipelineFilters(merged);
        const dashboard = await pipelineImplementation.dashboard(filters);

        const metrics = aggregateRunsByPeriod(dashboard.runs_by, options.period as RunsByPeriod);
        if (options.output === 'json') {
          screen.printLine(JSON.stringify(metrics, null, 2));
        } else {
          screen.printLine('\n=== Pipeline Runs by Period ===\n');
          screen.printLine(`Period: ${options.period}`);
          metrics.forEach((item) => {
            screen.printLine(
              `Period: ${item.period} | Total Runs: ${item.runs} | Pipeline: ${item.workflow}`
            );
          });
        }
      } catch (error) {
        logger.error('Failed to analyze pipeline runs by period', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('jobs-summary')
    .description('Display a summary of pipeline jobs')
    .option('--max-jobs <number>', 'Maximum number of jobs to list', '20')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option(
      '--weekends <mode>',
      'Weekend handling for averages: include, exclude, or weekends_only',
      'include'
    )
    .option(
      '--outlier-mode <mode>',
      'Outlier handling for averages: include, flag, or exclude',
      'include'
    )
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine('📊 Generating pipeline jobs summary...');
        const { pipelineImplementation } = createPipelineDependencies(command);

        const { jobs_summary } = await pipelineImplementation.dashboard(
          buildPipelineFilters(merged)
        );

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(jobs_summary, null, 2));
        } else {
          screen.printLine('\n=== Pipeline Jobs Summary ===\n\n');

          jobs_summary.forEach((item) => {
            screen.printLine(`Job name: ${item.job_name}`);
            screen.printLine(`Total Jobs: ${item.total_runs}`);
            screen.printLine(`Reruns: ${item.rerun_count}`);
            screen.printLine(`Success rate: ${item.success_rate}%`);
            screen.printLine(`Failure rate: ${item.failure_rate}%`);
            screen.printLine(`Average Duration Minutes: ${formatDuration(item.value, 'minutes')}`);
            printOutliers(item.outliers);
            screen.printLine(`Failure count: ${item.failure_count}`);
            screen.printLine('\n\n');
          });
        }
      } catch (error) {
        logger.error('Failed to generate jobs summary', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('jobs-time-execution')
    .description('View pipeline job execution times')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--job <name>', 'Filter by job name')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option(
      '--method <method>',
      'Statistical method: average, median, p75, p90, p95, min, max',
      'average'
    )
    .option(
      '--weekends <mode>',
      'Weekend handling for averages: include, exclude, or weekends_only',
      'include'
    )
    .option(
      '--outlier-mode <mode>',
      'Outlier handling for averages: include, flag, or exclude',
      'include'
    )
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      const metricMethod = normalizeMetricMethod(options.method);
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine(`⏱️  Analyzing job execution times (${metricMethod})...`);
        const { pipelineImplementation } = createPipelineDependencies(command);

        const { jobs_time } = await pipelineImplementation.dashboard(buildPipelineFilters(merged));

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(jobs_time, null, 2));
        } else {
          screen.printLine(`\n=== ${metricMethod.toUpperCase()} Job Execution Times ===\n`);
          jobs_time.forEach((item) => {
            screen.printLine(`Job: ${item.job_name}\n`);
            screen.printLine(`Total runs: ${item.count}`);
            screen.printLine(
              `${metricMethod.charAt(0).toUpperCase() + metricMethod.slice(1)} Execution Time: ${formatDuration(item.value, 'minutes')}`
            );
            printOutliers(item.outliers);
          });
        }
      } catch (error) {
        logger.error('Failed to analyze job execution times', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('jobs-steps-time')
    .description('View pipeline job steps execution times with selectable statistical method')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--job <name>', 'Filter by job name')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option(
      '--method <method>',
      'Statistical method: average, median, p75, p90, p95, min, max',
      'average'
    )
    .option(
      '--weekends <mode>',
      'Weekend handling for averages: include, exclude, or weekends_only',
      'include'
    )
    .option(
      '--outlier-mode <mode>',
      'Outlier handling for averages: include, flag, or exclude',
      'include'
    )
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      const metricMethod = normalizeMetricMethod(options.method);
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine(`⏱️  Analyzing job steps execution times (${metricMethod})...`);
        const { pipelineImplementation } = createPipelineDependencies(command);

        const { job_steps_time } = await pipelineImplementation.dashboard(
          buildPipelineFilters(merged)
        );

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(job_steps_time, null, 2));
        } else {
          screen.printLine(`\n=== ${metricMethod.toUpperCase()} Job Steps Execution Times ===\n`);
          job_steps_time.forEach((item) => {
            screen.printLine(`Step: ${item.name}`);
            screen.printLine(
              `Execution Time: ${formatDuration(item.value, 'minutes')} (${item.count} executions, method: ${metricMethod})`
            );
            printOutliers(item.outliers);
            screen.printLine('');
          });
        }
      } catch (error) {
        logger.error('Failed to analyze job steps execution times', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('jobs-by-status')
    .description('View pipeline jobs grouped by status')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option(
      '--weekends <mode>',
      'Weekend handling for averages: include, exclude, or weekends_only',
      'include'
    )
    .option(
      '--outlier-mode <mode>',
      'Outlier handling for averages: include, flag, or exclude',
      'include'
    )
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine('📊 Analyzing jobs by status...');
        const { pipelineImplementation } = createPipelineDependencies(command);

        const { jobs_by_status } = await pipelineImplementation.dashboard(
          buildPipelineFilters(merged)
        );

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(jobs_by_status, null, 2));
        } else {
          screen.heading('Jobs by Status');
          jobs_by_status.forEach((item) => {
            screen.printLine(`${item.Status}: ${item.Count}`);
          });
        }
      } catch (error) {
        logger.error('Failed to analyze jobs by status', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('deployment-frequency')
    .description('Calculate deployment frequency (DORA metric)')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--period <period>', 'Time period (day|week|month)', 'week')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine('🚀 Calculating deployment frequency...');
        const { config, deploymentFrequency } = createPipelineDependencies(command);
        const deploymentTargets = config.getDeploymentFrequencyTargets();

        const filters = buildPipelineFilters(merged);
        const metrics = await deploymentFrequency.getDeploymentFrequencyWithAllIntervals(filters);

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(metrics, null, 2));
        } else {
          screen.printLine('\n=== Deployment Frequency (DORA) ===\n');
          if (deploymentTargets.length > 0) {
            screen.printLine('Configured deployment targets:');
            deploymentTargets.forEach((target, index) => {
              screen.printLine(`${index + 1}. ${target.pipeline} / ${target.job}`);
            });
            screen.printLine('');
          }

          metrics.forEach((item) => {
            screen.printLine(
              `Period: ${item.days} (daily), ${item.weeks} (weekly), ${item.months} (monthly)`
            );
            screen.printLine(
              `Total Deployments: ${item.daily_counts} (daily), ${item.weekly_counts} (weekly), ${item.monthly_counts} (monthly)`
            );

            let rating = 'Low';
            if (options.period === 'day' && item.daily_counts >= 1) {
              rating = 'Elite';
            } else if (options.period === 'week' && item.weekly_counts >= 1) {
              rating = 'High';
            } else if (options.period === 'month' && item.monthly_counts >= 1) {
              rating = 'Medium';
            }
            screen.printLine(`\n📈 DORA Rating: ${rating}`);
          });
        }
      } catch (error) {
        logger.error('Failed to calculate deployment frequency', error);
        process.exit(1);
      }
    });

  pipelinesGroup
    .subcommand('lead-time')
    .description('Calculate lead time for changes (DORA metric)')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--raw-filters <filters>', 'Raw Provider filters string')
    .option('--pipeline <path>', 'Limit to a single deployment target pipeline')
    .option('--job <name>', 'Limit to a single deployment target job')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .option(
      '--weekends <mode>',
      'Weekend handling for averages: include, exclude, or weekends_only',
      'include'
    )
    .option(
      '--outlier-mode <mode>',
      'Outlier handling for averages: include, flag, or exclude',
      'include'
    )
    .option('--filter <name>', 'Apply a saved filter')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const merged = await resolveSavedFilterOptions(command, 'pipelines', options);
        screen.printLine('⏱️  Calculating lead time for changes...');
        const { pipelineImplementation } = createPipelineDependencies(command);

        const results = await pipelineImplementation.getLeadTime(
          buildPipelineFilters({ ...merged, workflow: options.pipeline })
        );

        if (options.output === 'json') {
          screen.printLine(
            JSON.stringify(
              {
                leadTime: results.map((result) => ({
                  pipeline: result.pipeline,
                  job: result.job,
                  leadTimeHours: Math.round((result.value / 60) * 100) / 100,
                  leadTimeMinutes: result.value,
                  deployments: result.count,
                  method: result.method,
                })),
              },
              null,
              2
            )
          );
          return;
        }

        screen.printLine('\n=== Lead Time for Changes (DORA) ===\n');

        if (results.length === 0) {
          screen.printLine(
            'No successful deployments found for the configured deployment targets.'
          );
          return;
        }

        results.forEach((result) => {
          const leadTimeHours = result.value / 60;

          screen.printLine(`Target: ${result.job} (${result.pipeline})`);
          screen.printLine(`Lead Time: ${formatDuration(result.value, 'minutes')}`);
          screen.printLine(`Deployments: ${result.count}`);

          let rating = 'Low';
          if (leadTimeHours < 24) {
            rating = 'Elite';
          } else if (leadTimeHours < 168) {
            rating = 'High';
          } else if (leadTimeHours < 720) {
            rating = 'Medium';
          }
          screen.printLine(`📈 DORA Rating: ${rating}\n`);
        });
      } catch (error) {
        logger.error('Failed to calculate lead time', error);
        process.exit(1);
      }
    });

  const detectGroup = pipelinesGroup
    .subcommand('detect')
    .description('Run read-only pipeline detectors');

  detectGroup
    .subcommand('flaky-tests')
    .description('Detect flaky test steps in the configured test jobs')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--event <events>', 'Filter runs by event (comma separated, e.g. push,pull_request)')
    .option('--min-runs <number>', 'Minimum runs a step must appear in to be assessed', '2')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const { config, pipelineRepository } = createPipelineDependencies(command);
        const detector = new PipelinesDetectorService(pipelineRepository, config);
        const minRuns = Number.parseInt(options.minRuns, 10);

        const report = await detector.detectFlakyTests({
          startDate: options.startDate,
          endDate: options.endDate,
          event: options.event,
          minRuns: Number.isNaN(minRuns) ? undefined : minRuns,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        screen.heading('Flaky Test Detection');
        screen.keyValue('Assessed steps', report.total);
        screen.keyValue('Flaky steps', report.matchedCount);
        screen.keyValue('Stable steps', report.unmatchedCount);
        screen.keyValue(
          'Flaky share',
          Number.isNaN(report.matchPercent) ? 'n/a' : `${report.matchPercent.toFixed(2)}%`
        );

        if (report.matchedCount > 0) {
          screen.printLine('\nFlaky steps:');
          report.matched.forEach((match) => {
            const rerun = match.item.rerunTransition;
            const rerunSuffix = rerun
              ? ` (rerun: attempt ${rerun.failedAttempt} failed, attempt ${rerun.passedAttempt} passed)`
              : '';

            screen.printLine(
              `- ${formatTargetLabel(match.item.kind, match.item.jobName)} / ${match.item.stepName}: ${match.item.failures} of ${match.item.runs} runs failed${rerunSuffix}`
            );
          });
        }

        if (report.unmatchedCount > 0) {
          screen.printLine('\nStable steps:');
          report.unmatched.forEach((step) => {
            screen.printLine(`- ${step.jobName} / ${step.stepName}: ${step.runs} runs`);
          });
        }
      } catch (error) {
        logger.error('Failed to detect flaky tests', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('test-failure-rate')
    .description('Show the failure rate of test steps in the configured test jobs')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--event <events>', 'Filter runs by event (comma separated, e.g. push,pull_request)')
    .option('--min-runs <number>', 'Minimum runs a step must appear in to be assessed', '2')
    .option(
      '--min-failure-rate <rate>',
      'Minimum failure rate (0 to 1) for a step to be listed as failing',
      '0'
    )
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const { config, pipelineRepository } = createPipelineDependencies(command);
        const detector = new PipelinesDetectorService(pipelineRepository, config);
        const minRuns = Number.parseInt(options.minRuns, 10);
        const minFailureRate = Number.parseFloat(options.minFailureRate);

        const report = await detector.detectTestFailureRate({
          startDate: options.startDate,
          endDate: options.endDate,
          event: options.event,
          minRuns: Number.isNaN(minRuns) ? undefined : minRuns,
          minFailureRate: Number.isNaN(minFailureRate) ? undefined : minFailureRate,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        screen.heading('Test Failure Rate');
        screen.keyValue('Assessed steps', report.total);
        screen.keyValue('Failing steps', report.matchedCount);
        screen.keyValue('Passing steps', report.unmatchedCount);
        screen.keyValue(
          'Failing share',
          Number.isNaN(report.matchPercent) ? 'n/a' : `${report.matchPercent.toFixed(2)}%`
        );

        const overallFailureRate = report.summary?.overallFailureRate;
        screen.keyValue(
          'Overall failure rate',
          typeof overallFailureRate === 'number' && Number.isFinite(overallFailureRate)
            ? `${(overallFailureRate * 100).toFixed(2)}%`
            : 'n/a'
        );

        if (report.matchedCount > 0) {
          screen.printLine('\nFailing steps:');
          report.matched.forEach((match) => {
            screen.printLine(
              `- ${formatTargetLabel(match.item.kind, match.item.jobName)} / ${match.item.stepName}: ${(match.item.failureRate * 100).toFixed(2)}% failed (${match.item.failures}/${match.item.runs})`
            );
          });
        }

        if (report.unmatchedCount > 0) {
          screen.printLine('\nPassing steps:');
          report.unmatched.forEach((step) => {
            screen.printLine(
              `- ${formatTargetLabel(step.kind, step.jobName)} / ${step.stepName}: ${(step.failureRate * 100).toFixed(2)}% failed (${step.failures}/${step.runs})`
            );
          });
        }
      } catch (error) {
        logger.error('Failed to calculate test failure rate', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('test-suite-duration')
    .description('Show the execution time of the configured test suite jobs')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--event <events>', 'Filter runs by event (comma separated, e.g. push,pull_request)')
    .option('--min-runs <number>', 'Minimum runs a suite must appear in to be measured', '1')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const { config, pipelineRepository } = createPipelineDependencies(command);
        const detector = new PipelinesDetectorService(pipelineRepository, config);
        const minRuns = Number.parseInt(options.minRuns, 10);

        const report = await detector.detectTestSuiteDuration({
          startDate: options.startDate,
          endDate: options.endDate,
          event: options.event,
          minRuns: Number.isNaN(minRuns) ? undefined : minRuns,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        screen.heading('Test Suite Duration');
        screen.keyValue('Configured suites', report.total);
        screen.keyValue('Measured suites', report.matchedCount);
        screen.keyValue('Missing suites', report.unmatchedCount);

        if (report.matchedCount > 0) {
          screen.printLine('\nMeasured suites:');
          report.matched.forEach((match) => {
            const suite = match.item;
            screen.printLine(
              `- ${formatTargetLabel(suite.kind, suite.jobName)} (${suite.workflowPath})`
            );
            screen.printLine(
              `  average ${suite.averageMinutes.toFixed(2)} min | median ${suite.medianMinutes.toFixed(2)} | min ${suite.minMinutes.toFixed(2)} | max ${suite.maxMinutes.toFixed(2)} | latest ${suite.latestMinutes.toFixed(2)} (${suite.runs} runs)`
            );
          });
        }

        if (report.unmatchedCount > 0) {
          screen.printLine('\nMissing suites:');
          report.unmatched.forEach((suite) => {
            screen.printLine(
              `- ${formatTargetLabel(suite.kind, suite.jobName)} (${suite.workflowPath}): no completed runs in the window`
            );
          });
        }
      } catch (error) {
        logger.error('Failed to calculate test suite duration', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('test-suite-continuity')
    .description('Show whether configured test suites run in every matching pipeline run')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--event <events>', 'Filter runs by event (comma separated, e.g. push,pull_request)')
    .option(
      '--min-coverage <ratio>',
      'Minimum run coverage (0 to 1) for a target to be continuous',
      '1'
    )
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const { config, pipelineRepository } = createPipelineDependencies(command);
        const detector = new PipelinesDetectorService(pipelineRepository, config);
        const minCoverage = Number.parseFloat(options.minCoverage);

        const report = await detector.detectTestSuiteContinuity({
          startDate: options.startDate,
          endDate: options.endDate,
          event: options.event,
          minCoverage: Number.isNaN(minCoverage) ? undefined : minCoverage,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        const summary = report.summary ?? {};
        const configuredMinCoverage = Number(summary.minCoverage ?? 1);

        screen.heading('Test Suite Continuity');
        screen.keyValue('Configured targets', report.total);
        screen.keyValue('Continuous targets', report.matchedCount);
        screen.keyValue('Non-continuous targets', report.unmatchedCount);
        screen.keyValue(
          'Continuity share',
          Number.isNaN(report.matchPercent) ? 'n/a' : `${report.matchPercent.toFixed(2)}%`
        );
        screen.keyValue('Targets without runs', Number(summary.targetsWithoutRuns ?? 0));
        screen.keyValue('Matching workflow runs', Number(summary.totalWorkflowRuns ?? 0));
        screen.keyValue('Minimum coverage', `${(configuredMinCoverage * 100).toFixed(0)}%`);

        if (report.matchedCount > 0) {
          screen.printLine('\nContinuous targets:');
          report.matched.forEach((match) => {
            const item = match.item;
            screen.printLine(
              `- ${formatTargetLabel(item.kind, item.jobName)} (${item.workflowPath}): ${item.runsWithJob} of ${item.runs} runs contain the job`
            );
          });
        }

        if (report.unmatchedCount > 0) {
          screen.printLine('\nNon-continuous targets:');
          report.unmatched.forEach((item) => {
            const detail = item.hasRuns
              ? `${item.runsWithJob} of ${item.runs} runs contain the job`
              : 'no matching workflow runs in the window';
            screen.printLine(
              `- ${formatTargetLabel(item.kind, item.jobName)} (${item.workflowPath}): ${detail}`
            );
          });
        }
      } catch (error) {
        logger.error('Failed to calculate test suite continuity', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('integration-test-executions')
    .description('Count executions of dedicated integration test jobs')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--event <events>', 'Filter runs by event (comma separated, e.g. push,pull_request)')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('PipelinesCommand');
      try {
        const { config, pipelineRepository } = createPipelineDependencies(command);
        const detector = new PipelinesDetectorService(pipelineRepository, config);

        const report = await detector.detectIntegrationTestExecutions({
          startDate: options.startDate,
          endDate: options.endDate,
          event: options.event,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        const summary = report.summary ?? {};

        screen.heading('Integration Test Executions');
        screen.keyValue(
          'Configured integration targets',
          Number(summary.configuredIntegrationTargets ?? report.total)
        );
        screen.keyValue(
          'Targets with executions',
          Number(summary.targetsWithExecutions ?? report.matchedCount)
        );
        screen.keyValue(
          'Targets without executions',
          Number(summary.targetsWithoutExecutions ?? report.unmatchedCount)
        );
        screen.keyValue('Total executions', Number(summary.totalExecutions ?? 0));
        screen.keyValue('Matching workflow runs', Number(summary.totalRuns ?? 0));

        if (report.matchedCount > 0) {
          screen.printLine('\nIntegration test jobs:');
          report.matched.forEach((match) => {
            const item = match.item;
            screen.printLine(
              `- ${formatTargetLabel(item.kind, item.jobName)} (${item.workflowPath}): ${item.executions} execution(s) across ${item.runs} matching runs`
            );
          });
        }

        if (report.unmatchedCount > 0) {
          screen.printLine('\nTargets without executions:');
          report.unmatched.forEach((item) => {
            screen.printLine(
              `- ${formatTargetLabel(item.kind, item.jobName)} (${item.workflowPath}): no matching job executions in the window`
            );
          });
        }
      } catch (error) {
        logger.error('Failed to count integration test executions', error);
        process.exit(1);
      }
    });
}
