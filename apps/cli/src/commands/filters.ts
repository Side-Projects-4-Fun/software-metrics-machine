import type { SmmCommand } from './smm-command';
import type { DashboardFilters, DashboardSection, SavedFilterEntry } from '@smmachine/core';
import { defaultFilters } from '@smmachine/core';
import { listFilters, saveFilter, showFilter, deleteFilter } from './helpers/filter-helper';

import type { Screen } from '../screen';
import type { OptionValues } from 'commander';
const VALID_SECTIONS: DashboardSection[] = [
  'pipelines',
  'change-requests',
  'source-code',
  'issues',
  'engineering-health',
  'architecture',
  'sonarqube',
  'insights',
];

function parseSection(value: string): DashboardSection {
  if (VALID_SECTIONS.includes(value as DashboardSection)) {
    return value as DashboardSection;
  }
  throw new Error(`Invalid section: ${value}. Must be one of: ${VALID_SECTIONS.join(', ')}`);
}

function buildFiltersFromOptions(options: Record<string, unknown>): DashboardFilters {
  return {
    ...defaultFilters,
    startDate: (options.startDate as string) ?? '',
    endDate: (options.endDate as string) ?? '',
    workflowSelector: options.workflowSelector as string | undefined,
    workflowStatus: parseArrayOption(options.workflowStatus),
    workflowConclusions: parseArrayOption(options.workflowConclusions),
    jobSelector: parseArrayOption(options.jobSelector),
    branch: parseArrayOption(options.branch),
    event: parseArrayOption(options.event),
    authorSelect: parseArrayOption(options.authorSelect),
    excludeAuthorSelect: parseArrayOption(options.excludeAuthorSelect),
    excludeCommenterSelect: parseArrayOption(options.excludeCommenterSelect),
    labelSelector: parseArrayOption(options.labelSelector),
    changeRequestStatus:
      (options.changeRequestStatus as DashboardFilters['changeRequestStatus']) ||
      defaultFilters.changeRequestStatus,
    aggregateBy: (options.aggregateBy as string) ?? defaultFilters.aggregateBy,
    weekends: (options.weekends as DashboardFilters['weekends']) ?? defaultFilters.weekends,
    outlierMode:
      (options.outlierMode as DashboardFilters['outlierMode']) ?? defaultFilters.outlierMode,
    rawFilters: (options.rawFilters as string) ?? '',
    metric: options.metric as string | undefined,
    category: options.category as string | undefined,
    compareStartDate: (options.compareStartDate as string) ?? '',
    compareEndDate: (options.compareEndDate as string) ?? '',
    period: (options.period as DashboardFilters['period']) ?? defaultFilters.period,
    ignorePatternFiles: (options.ignorePatternFiles as string) ?? '',
    includePatternFiles: (options.includePatternFiles as string) ?? '',
    authorSelectSourceCode: parseArrayOption(options.authorSelectSourceCode),
    topEntries:
      typeof options.topEntries === 'number'
        ? options.topEntries
        : Number(options.topEntries) || defaultFilters.topEntries,
    typeChurn: (options.typeChurn as string) ?? defaultFilters.typeChurn,
    aggregateMetric: (options.aggregateMetric as string) ?? defaultFilters.aggregateMetric,
    sonarqubeRemoveFolders:
      options.sonarqubeRemoveFolders !== undefined
        ? options.sonarqubeRemoveFolders === 'true' || options.sonarqubeRemoveFolders === true
        : defaultFilters.sonarqubeRemoveFolders,
    timezone: (options.timezone as string) ?? '',
  };
}

function parseArrayOption(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String);
  }
  if (typeof value === 'string' && value.length > 0) {
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function textOrNone(value?: string): string {
  return value || '(none)';
}

function printFilterDetails(screen: Screen, entry: SavedFilterEntry): void {
  screen.printLine(`\nFilter: ${entry.name}`);
  screen.printLine(`Section: ${entry.section}`);
  screen.printLine(`Repository: ${textOrNone(entry.repository)}`);
  screen.printLine(`Created: ${entry.createdAt}`);
  screen.printLine(`ID: ${entry.id}`);
  screen.printLine('\nFilter values:');

  const f = entry.filters;
  screen.printLine(`  startDate: ${textOrNone(f.startDate)}`);
  screen.printLine(`  endDate: ${textOrNone(f.endDate)}`);
  screen.printLine(`  workflowSelector: ${textOrNone(f.workflowSelector)}`);
  screen.printLine(`  jobSelector: ${textOrNone(f.jobSelector.join(', '))}`);
  screen.printLine(`  authorSelect: ${textOrNone(f.authorSelect.join(', '))}`);
  screen.printLine(`  excludeAuthorSelect: ${textOrNone(f.excludeAuthorSelect.join(', '))}`);
  screen.printLine(`  excludeCommenterSelect: ${textOrNone(f.excludeCommenterSelect.join(', '))}`);
  screen.printLine(`  labelSelector: ${textOrNone(f.labelSelector.join(', '))}`);
  screen.printLine(`  changeRequestStatus: ${textOrNone(f.changeRequestStatus)}`);
  screen.printLine(`  aggregateBy: ${f.aggregateBy}`);
  screen.printLine(`  weekends: ${f.weekends}`);
  screen.printLine(`  outlierMode: ${f.outlierMode}`);
  screen.printLine(`  rawFilters: ${textOrNone(f.rawFilters)}`);
  screen.printLine(`  ignorePatternFiles: ${textOrNone(f.ignorePatternFiles)}`);
  screen.printLine(`  includePatternFiles: ${textOrNone(f.includePatternFiles)}`);
  screen.printLine(`  topEntries: ${f.topEntries}`);
  screen.printLine(`  typeChurn: ${textOrNone(f.typeChurn)}`);
  screen.printLine(`  metric: ${textOrNone(f.metric)}`);
  screen.printLine(`  category: ${textOrNone(f.category)}`);
  screen.printLine(`  compareStartDate: ${textOrNone(f.compareStartDate)}`);
  screen.printLine(`  compareEndDate: ${textOrNone(f.compareEndDate)}`);
  screen.printLine(`  period: ${f.period}`);
  screen.printLine(`  aggregateMetric: ${f.aggregateMetric}`);
  screen.printLine(`  sonarqubeRemoveFolders: ${f.sonarqubeRemoveFolders}`);
  screen.printLine(`  timezone: ${textOrNone(f.timezone)}`);
}

function formatEntryLine(
  index: number,
  entry: { id: string; name: string; section: string; repository: string; createdAt: string }
): string {
  const repo = entry.repository || '(none)';
  return `${index + 1}. [${entry.section}] ${entry.name}  repository: ${repo}  created: ${entry.createdAt}`;
}

export function createFiltersCommands(program: SmmCommand): void {
  const filtersGroup = program.subcommand('filters').description('Manage saved filters');

  filtersGroup
    .subcommand('list')
    .description('List saved filters')
    .option('--section <section>', 'Filter by section (pipelines, change-requests, etc.)')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const screen = command.getScreen();

      try {
        const section = options.section ? parseSection(options.section) : undefined;
        const entries = await listFilters(command, section);

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(entries, null, 2));
          return;
        }

        if (entries.length === 0) {
          screen.printLine('No saved filters found.');
          return;
        }

        screen.printLine('\nSaved Filters:');
        for (let i = 0; i < entries.length; i += 1) {
          screen.printLine(formatEntryLine(i, entries[i]));
        }
      } catch (error) {
        screen.printLine(
          `Error: ${error instanceof Error ? error.message : 'Failed to list filters'}`
        );
        process.exit(1);
      }
    });

  filtersGroup
    .subcommand('save <name>')
    .description('Save current filter options as a named filter')
    .requiredOption(
      '--section <section>',
      'Section for the filter (pipelines, change-requests, etc.)'
    )
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--workflow-selector <name>', 'Workflow name filter')
    .option('--job-selector <name>', 'Job name filter')
    .option('--branch <branches>', 'Branch filter (comma-separated)')
    .option('--authors <authors>', 'Authors filter (comma-separated)')
    .option('--exclude-authors <authors>', 'Authors to exclude (comma-separated)')
    .option('--exclude-commenters <commenters>', 'Commenters to exclude (comma-separated)')
    .option('--labels <labels>', 'Labels filter (comma-separated)')
    .option('--change-request-status <status>', 'Change request status (open|closed|merged|draft)')
    .option('--aggregate-by <period>', 'Aggregation period (day|week|month)')
    .option('--weekends <mode>', 'Weekend handling (include|exclude|weekends_only)')
    .option('--outlier-mode <mode>', 'Outlier handling (include|flag|exclude)')
    .option('--raw-filters <filters>', 'Raw provider filters')
    .option('--ignore-pattern-files <pattern>', 'Files to ignore')
    .option('--include-pattern-files <pattern>', 'Files to include')
    .option('--top-entries <number>', 'Top N entries')
    .option('--type-churn <type>', 'Churn type')
    .option('--metric <metric>', 'Engineering health metric')
    .option('--category <category>', 'Engineering health category')
    .option('--compare-start-date <date>', 'Comparison start date')
    .option('--compare-end-date <date>', 'Comparison end date')
    .option('--period <period>', 'Time period (day|week|month)')
    .option('--sonarqube-remove-folders', 'Remove folder prefix in SonarQube')
    .option('--timezone <tz>', 'Timezone (e.g., America/Sao_Paulo)')
    .actionWithSmm(async (name: string, options: OptionValues, command: SmmCommand) => {
      const screen = command.getScreen();

      try {
        const section = parseSection(options.section);
        const filters = buildFiltersFromOptions(options);
        const repository = command.getConfiguration().githubRepository ?? '';

        const entry = await saveFilter(command, section, name, filters, repository);

        screen.printLine(`Saved filter: "${entry.name}" [${entry.section}]`);
        screen.printLine(`ID: ${entry.id}`);
      } catch (error) {
        screen.printLine(
          `Error: ${error instanceof Error ? error.message : 'Failed to save filter'}`
        );
        process.exit(1);
      }
    });

  filtersGroup
    .subcommand('show <name>')
    .description('Show details of a saved filter')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (name: string, options: OptionValues, command: SmmCommand) => {
      const screen = command.getScreen();

      try {
        const entry = await showFilter(command, name);

        if (!entry) {
          screen.printLine(`Filter "${name}" not found.`);
          return;
        }

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(entry, null, 2));
          return;
        }

        printFilterDetails(screen, entry);
      } catch (error) {
        screen.printLine(
          `Error: ${error instanceof Error ? error.message : 'Failed to show filter'}`
        );
        process.exit(1);
      }
    });

  filtersGroup
    .subcommand('delete <name>')
    .description('Delete a saved filter by name or ID')
    .actionWithSmm(async (name: string, _options: OptionValues, command: SmmCommand) => {
      const screen = command.getScreen();

      try {
        const deleted = await deleteFilter(command, name);

        if (!deleted) {
          screen.printLine(`Filter "${name}" not found.`);
          return;
        }

        screen.printLine(`Deleted filter: "${name}"`);
      } catch (error) {
        screen.printLine(
          `Error: ${error instanceof Error ? error.message : 'Failed to delete filter'}`
        );
        process.exit(1);
      }
    });
}
