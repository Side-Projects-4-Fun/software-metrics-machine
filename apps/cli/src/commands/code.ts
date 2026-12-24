import type { SmmCommand } from './smm-command';
import {
  AromaDrLocalAnalysis,
  TEST_SMELL_FRAMEWORKS,
  TEST_SMELL_LANGUAGES,
  BigOService,
  CodemaatFactory,
  CodemaatService,
  GitFactory,
  OneToOneTestFilesService,
  PairingFactory,
  TestSmellsFactory,
  stringifyCsv,
} from '@smmachine/core';
import type {
  DetectionReport,
  ProductionFileTestMapping,
  TestSmellFramework,
  TestSmellLanguage,
  TestSmellsService,
} from '@smmachine/core';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';
import type { CodeChurn } from '@smmachine/core/providers/codemaat/types';
import type { Screen } from '../screen';
import fs from 'fs';
import path from 'path';

function resolveDevCodemaatScriptPath(): string | undefined {
  const candidates = [
    path.resolve(__dirname, '../../fetch-codemaat.sh'),
    path.resolve(__dirname, '../fetch-codemaat.sh'),
    path.resolve(process.cwd(), 'fetch-codemaat.sh'),
  ];

  return candidates.find((candidate) => fs.existsSync(candidate));
}

export function createCodeCommands(program: SmmCommand): void {
  const codeGroup = program.subcommand('code').description('Code analysis operations');
  const screen = program.getScreen();

  codeGroup
    .subcommand('big-o')
    .description('Analyze Big O complexity risk for source files')
    .option('--search <text>', 'Filter files by repository-relative path')
    .option('--ignore-files <patterns>', 'Comma-separated repository-relative patterns to ignore')
    .option('--include-only <patterns>', 'Comma-separated repository-relative patterns to include')
    .option('--file <path>', 'Show line-level Big O analysis for a repository-relative file')
    .option('--limit <number>', 'Maximum files to analyze when listing summaries', '200')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        const service = new BigOService(command.getConfiguration());

        if (options.file) {
          const analysis = await service.analyzeFile(options.file);

          if (options.output === 'json') {
            screen.printLine(JSON.stringify(analysis, null, 2));
            return;
          }

          if (options.output === 'csv') {
            const rows: string[][] = [['line_number', 'classification', 'reason', 'content']];
            for (const line of analysis.lines) {
              rows.push([String(line.lineNumber), line.classification, line.reason, line.content]);
            }
            screen.printLine(stringifyCsv(rows, false));
            return;
          }

          screen.printLine('\n=== Big O File Analysis ===\n');
          screen.printLine(`File: ${analysis.filePath}`);
          screen.printLine(`Classification: ${analysis.classification}`);
          screen.printLine(
            `Score: ${analysis.score}${analysis.needsHelp ? ' (needs performance attention)' : ''}`
          );
          screen.printLine('\nClassified lines:');
          for (const line of analysis.lines) {
            screen.printLine(
              `- ${line.lineNumber}: ${line.classification} (${line.reason}) ${line.content.trim()}`
            );
          }
          return;
        }

        const files = await service.listFiles({
          search: options.search,
          ignorePatterns: options.ignoreFiles,
          includePatterns: options.includeOnly,
          limit: Number(options.limit),
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ files }, null, 2));
          return;
        }

        if (options.output === 'csv') {
          const rows: string[][] = [['file_path', 'classification', 'score', 'needs_help']];
          for (const file of files) {
            rows.push([
              file.filePath,
              file.classification,
              String(file.score),
              String(file.needsHelp),
            ]);
          }
          screen.printLine(stringifyCsv(rows, false));
          return;
        }

        screen.printLine('\n=== Big O Source File Analysis ===\n');
        screen.printLine(`Files analyzed: ${files.length}`);
        for (const file of files) {
          const help = file.needsHelp ? ' needs performance attention' : '';
          screen.printLine(
            `- ${file.filePath}: ${file.classification}, score ${file.score}${help}`
          );
        }
      } catch (error) {
        logger.error('Failed to analyze Big O complexity', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('summary')
    .description('View code summary with pairing insights')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('📊 Generating code summary...');

        const config = command.getConfiguration();
        const pairingService = PairingFactory.create(
          config,
          logger,
          new TimeZoneProvider(config.timezone)
        );
        const summary = await pairingService.getPairingIndex({
          startDate: options.startDate,
          endDate: options.endDate,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(summary, null, 2));
          return;
        }

        if (options.output === 'csv') {
          const rows: string[][] = [['section', 'metric', 'value']];
          rows.push([
            'pairing',
            'pairing_index_percentage',
            String(summary.pairingIndexPercentage ?? 0),
          ]);
          rows.push([
            'pairing',
            'total_analyzed_commits',
            String(summary.totalAnalyzedCommits ?? 0),
          ]);
          rows.push(['pairing', 'paired_commits', String(summary.pairedCommits ?? 0)]);

          for (const pair of summary.topPairings || []) {
            rows.push([
              'top_pair',
              `${pair.author} + ${pair.coAuthor}`,
              String(pair.pairedCommits),
            ]);
          }

          for (const commit of summary.latestPairedCommits || []) {
            rows.push([
              'latest_paired_commit',
              `${commit.hash.slice(0, 8)}:${commit.subject || ''}`,
              `${commit.author}|${(commit.coAuthors || []).join('|')}`,
            ]);
          }

          screen.printLine(stringifyCsv(rows, false));
          return;
        }

        screen.printLine('\n=== Code Summary ===\n');
        screen.printLine(`Pairing Index: ${summary.pairingIndexPercentage ?? 0}%`);
        screen.printLine(`Total Commits: ${summary.totalAnalyzedCommits ?? 0}`);
        screen.printLine(`Paired Commits: ${summary.pairedCommits ?? 0}`);

        if (summary.topPairings && summary.topPairings.length > 0) {
          screen.printLine('\nWho paired the most with whom:');
          for (const pair of summary.topPairings) {
            screen.printLine(`- ${pair.author} + ${pair.coAuthor}: ${pair.pairedCommits}`);
          }
        }

        if (summary.latestPairedCommits && summary.latestPairedCommits.length > 0) {
          screen.printLine('\nLatest 20 paired commits:');
          for (const commit of summary.latestPairedCommits) {
            const date = new Date(commit.timestamp).toISOString();
            screen.printLine(`- ${commit.hash.slice(0, 8)} ${date}`);
            screen.printLine(`  Author: ${commit.author}`);
            screen.printLine(`  Co-authors: ${commit.coAuthors.join(', ')}`);
            screen.printLine(`  Subject: ${commit.subject || '(no subject)'}`);
          }
        }

        screen.printLine('\n✅ Summary generated');
      } catch (error) {
        logger.error('Failed to generate code summary', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('fetch-commits')
    .description('Analyze change sets from git repository')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--authors <list>', 'Comma-separated list of authors to filter')
    .option('--force', 'Force refetch commits from git and bypass cache')
    .option('--buffer <size>', 'Max buffer size in MB for git output (default: 100)', '100')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('🔍 Analyzing change sets...');
        const config = command.getConfiguration();
        const repoPath = config.gitRepositoryLocation;

        const factory = GitFactory.create(config, logger);

        const result = await factory.fetchCommits({
          startDate: options.startDate,
          endDate: options.endDate,
          selectedAuthors: parseAuthors(options.authors),
          forceRefresh: options.force,
          maxBuffer: Number(options.buffer),
        });
        const commits = result;

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ commits: commits.length }, null, 2));
        } else {
          screen.printLine('\n=== Change Set Analysis ===\n');
          screen.printLine(`Repository: ${repoPath}`);
          screen.printLine(`Total Commits: ${commits.length}`);
          if (options.startDate) screen.printLine(`Start Date: ${options.startDate}`);
          if (options.endDate) screen.printLine(`End Date: ${options.endDate}`);
        }
      } catch (error) {
        const isMaxBufferError = error instanceof Error && error.message.includes('maxBuffer');

        if (isMaxBufferError) {
          logger.error(
            `The git output exceeded the buffer limit. ` +
              `Try increasing it with: --buffer <larger_number_in_MB>`
          );
        } else {
          logger.error('Failed to analyze change sets', error);
        }
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('codemaat-fetch')
    .description('Fetch CodeMaat CSV data from the git repository')
    .requiredOption('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .requiredOption('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--subfolder <path>', 'Subfolder within the repository to analyze', '')
    .option(
      '--group-depth <depth>',
      'Directory depth used to auto-generate CodeMaat grouping layers'
    )
    .option(
      '--min-revs <number>',
      'Minimum number of revisions to include in a coupling analysis',
      '5'
    )
    .option(
      '--min-shared-revs <number>',
      'Minimum number of shared revisions to include in a coupling analysis',
      '5'
    )
    .option('--min-coupling <number>', 'Minimum coupling threshold in percentage', '30')
    .option('--force', 'Force regeneration of CodeMaat CSV files')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('🔍 Running CodeMaat analysis...');
        const config = command.getConfiguration();
        const fetchRepository = CodemaatFactory.createWriteRepository(config, logger);
        const parsedGroupDepth =
          typeof options.groupDepth === 'string' ? Number(options.groupDepth) : undefined;
        const scriptPath = resolveDevCodemaatScriptPath();
        const result = fetchRepository.fetch({
          startDate: options.startDate,
          endDate: options.endDate,
          subfolder: options.subfolder,
          groupDepth:
            parsedGroupDepth && Number.isFinite(parsedGroupDepth) && parsedGroupDepth > 0
              ? Math.floor(parsedGroupDepth)
              : undefined,
          minRevs: Number(options.minRevs),
          minSharedRevs: Number(options.minSharedRevs),
          minCoupling: Number(options.minCoupling),
          force: options.force,
          scriptPath,
        });

        if (options.output === 'json') {
          screen.printLine(
            JSON.stringify(
              {
                scriptPath,
                repository: result.repository,
                outputDirectory: result.outputDirectory,
                stdout: result.stdout,
              },
              null,
              2
            )
          );
        } else {
          screen.printLine('\n=== CodeMaat Fetch ===\n');
          screen.printLine(`Script Path: ${scriptPath}`);
          screen.printLine(`Repository: ${result.repository}`);
          screen.printLine(`Output Directory: ${result.outputDirectory}`);
          screen.printLine(result.stdout.trimEnd());
        }

        if (result.persistedRecords !== undefined) {
          screen.printLine(`Persisted CodeMaat metrics: ${result.persistedRecords} records`);
        }
      } catch (error) {
        logger.error('Failed to run CodeMaat analysis', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('churn')
    .description('Calculate code churn metrics')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--authors <list>', 'Comma-separated list of authors to filter')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('📊 Calculating code churn...');
        const repository = CodemaatFactory.create(command.getConfiguration(), logger);
        const codemaatService = new CodemaatService(repository);

        if (options.authors) {
          const authors = parseAuthors(options.authors);
          const authorChurn = await codemaatService.getAuthorChurn({
            startDate: options.startDate,
            endDate: options.endDate,
            authors,
          });

          if (options.output === 'json') {
            screen.printLine(JSON.stringify({ authorChurn }, null, 2));
          } else {
            screen.printLine('\n=== Author Churn Metrics ===\n');
            screen.printLine(`Authors: ${authors?.join(', ')}`);
            screen.printLine(`Records: ${authorChurn.length}`);
            for (const row of authorChurn) {
              screen.printLine(
                `  ${row.author}: +${row.added} -${row.deleted} (${row.commits} commits)`
              );
            }
          }
          return;
        }

        const metrics = await codemaatService.getCodeChurn({
          startDate: options.startDate,
          endDate: options.endDate,
        });
        const churnRows = metrics.data;
        const totalCommits = churnRows.reduce(
          (sum: number, row: CodeChurn) => sum + (row.commits || 0),
          0
        );
        const linesAdded = churnRows.reduce(
          (sum: number, row: CodeChurn) => sum + (row.added || 0),
          0
        );
        const linesRemoved = churnRows.reduce(
          (sum: number, row: CodeChurn) => sum + (row.deleted || 0),
          0
        );

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ codeChurn: churnRows }, null, 2));
        } else {
          screen.printLine('\n=== Code Churn Metrics ===\n');
          screen.printLine(`Data Points: ${churnRows.length}`);
          screen.printLine(`Total Commits: ${totalCommits}`);
          screen.printLine(`Lines Added: ${linesAdded}`);
          screen.printLine(`Lines Removed: ${linesRemoved}`);
          screen.printLine(`Churn: ${linesAdded + linesRemoved}`);
        }
      } catch (error) {
        logger.error('Failed to calculate code churn', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('coupling')
    .description('Analyze code coupling between modules')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--min-coupling <number>', 'Minimum coupling threshold', '0.3')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('🔗 Analyzing code coupling...');
        const repository = CodemaatFactory.create(command.getConfiguration(), logger);
        const codemaatService = new CodemaatService(repository);
        const coupling = await codemaatService.getFileCoupling({
          ignorePatterns: undefined,
          startDate: options.startDate,
          endDate: options.endDate,
          minCoupling: options.minCoupling ? Number(options.minCoupling) : undefined,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ coupling }, null, 2));
        } else {
          screen.printLine('\n=== Code Coupling Analysis ===\n');
          screen.printLine(`Min Coupling Threshold: ${options.minCoupling}`);
          screen.printLine(`Relationships: ${coupling.length}`);
        }
      } catch (error) {
        logger.error('Failed to analyze code coupling', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('entity-churn')
    .description('Calculate entity-level churn metrics')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--top <number>', 'Show top N entities', '20')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('📊 Calculating entity churn...');
        const repository = CodemaatFactory.create(command.getConfiguration(), logger);
        const codemaatService = new CodemaatService(repository);
        const metrics = await codemaatService.getCodeChurn({
          startDate: options.startDate,
          endDate: options.endDate,
        });
        const churnRows = metrics.data;
        const totalChurn = churnRows.reduce(
          (sum: number, row: CodeChurn) => sum + (row.added || 0) + (row.deleted || 0),
          0
        );

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ codeChurn: churnRows }, null, 2));
        } else {
          screen.printLine('\n=== Entity Churn Metrics ===\n');
          screen.printLine(`Top Entities: ${options.top}`);
          screen.printLine(`Total Churn: ${totalChurn}`);
        }
      } catch (error) {
        logger.error('Failed to calculate entity churn', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('entity-effort')
    .description('Calculate entity effort metrics')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--top <number>', 'Show top N entities', '20')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('⏱️  Calculating entity effort...');
        const repository = CodemaatFactory.create(command.getConfiguration(), logger);
        const codemaatService = new CodemaatService(repository);
        const maxRows = Number(options.top);
        const metrics = await codemaatService.getEntityEffort({
          top: Number.isFinite(maxRows) ? maxRows : undefined,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ entityEffort: metrics || [] }, null, 2));
        } else {
          screen.printLine('\n=== Entity Effort Metrics ===\n');
          screen.printLine(`Top Entities: ${metrics.length}`);
        }
      } catch (error) {
        logger.error('Failed to calculate entity effort', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('entity-ownership')
    .description('Analyze entity ownership by developers')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--entity <path>', 'Specific entity/file to analyze')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('👥 Analyzing entity ownership...');
        const repository = CodemaatFactory.create(command.getConfiguration(), logger);
        const codemaatService = new CodemaatService(repository);
        const metrics = await codemaatService.getEntityOwnership({
          authors: undefined,
          top: 100,
        });
        const filteredMetrics = options.entity
          ? metrics.filter((row) => row.entity.includes(options.entity))
          : metrics;

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ ownership: filteredMetrics }, null, 2));
        } else {
          screen.printLine('\n=== Entity Ownership Analysis ===\n');
          if (options.entity) {
            screen.printLine(`Entity: ${options.entity}`);
          }
          screen.printLine(`Ownership Records: ${filteredMetrics.length}`);
        }
      } catch (error) {
        logger.error('Failed to analyze entity ownership', error);
        process.exit(1);
      }
    });

  const detectGroup = codeGroup.subcommand('detect').description('Run read-only code detectors');

  detectGroup
    .subcommand('test-smells')
    .description('Count test smells in the local test suite')
    .option('--language <language>', 'Filter test files by language')
    .option('--framework <framework>', 'Filter test files by framework')
    .option('--include <patterns>', 'Comma-separated repository-relative include patterns')
    .option('--ignore <patterns>', 'Comma-separated repository-relative ignore patterns')
    .option('--limit <number>', 'Maximum test files to analyze', '500')
    .option('--refresh', 'Re-run analysis instead of using cached results', false)
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        const config = command.getConfiguration();
        const service = TestSmellsFactory.createService(config, logger);
        const limit = Number.parseInt(options.limit, 10);

        const report = await service.detectTestSmells({
          language: parseTestSmellLanguage(options.language),
          framework: parseTestSmellFramework(options.framework),
          includePatterns: options.include,
          ignorePatterns: options.ignore,
          limit: Number.isNaN(limit) ? undefined : limit,
          refresh: Boolean(options.refresh),
        });

        renderTestSmellsReport(screen, report, options.output);
      } catch (error) {
        logger.error('Failed to detect test smells', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('one-to-one-test-files')
    .description('Show the proportion of production files with exactly one test file')
    .option('--include <patterns>', 'Comma-separated repository-relative include patterns')
    .option('--ignore <patterns>', 'Comma-separated repository-relative ignore patterns')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        const service = new OneToOneTestFilesService(command.getConfiguration());
        const report = await service.detectOneToOneTestFiles({
          includePatterns: options.include,
          ignorePatterns: options.ignore,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        screen.printLine(`\n${formatOneToOneTestFilesReport(report)}`);
      } catch (error) {
        logger.error('Failed to detect one-to-one test files', error);
        process.exit(1);
      }
    });

  const testSmellsGroup = codeGroup
    .subcommand('test-smells')
    .description('Run the test-smell provider');

  testSmellsGroup
    .subcommand('run')
    .description('Start the AromaDr container and analyze the local test suite')
    .option('--container-name <name>', 'AromaDr container name', 'aromadr')
    .option('--container-image <image>', 'AromaDr Docker image', 'publioblenilio/aromadr')
    .option('--port <port>', 'Host port mapped to the AromaDr backend', '3000')
    .option('--language <language>', 'Filter test files by language')
    .option('--framework <framework>', 'Filter test files by framework')
    .option('--include <patterns>', 'Comma-separated repository-relative include patterns')
    .option('--ignore <patterns>', 'Comma-separated repository-relative ignore patterns')
    .option('--limit <number>', 'Maximum test files to analyze', '500')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        const config = command.getConfiguration();
        const analysis = new AromaDrLocalAnalysis(logger);
        const { hostUrl } = await analysis.run({
          containerName: String(options.containerName),
          containerImage: String(options.containerImage),
          hostPort: String(options.port),
        });

        screen.printLine(`AromaDr is ready at ${hostUrl}`);

        const service = TestSmellsFactory.createService(config, logger, hostUrl);
        const limit = Number.parseInt(options.limit, 10);

        const report = await service.detectTestSmells({
          language: parseTestSmellLanguage(options.language),
          framework: parseTestSmellFramework(options.framework),
          includePatterns: options.include,
          ignorePatterns: options.ignore,
          limit: Number.isNaN(limit) ? undefined : limit,
          refresh: true,
        });

        renderTestSmellsReport(screen, report, options.output);
      } catch (error) {
        logger.error('Failed to run the test-smell provider', error);
        process.exit(1);
      }
    });

  codeGroup
    .subcommand('pairing-index')
    .description('Calculate developer pairing index')
    .option('--start-date <date>', 'Start date (YYYY-MM-DD)')
    .option('--end-date <date>', 'End date (YYYY-MM-DD)')
    .option('--min-shared <number>', 'Minimum shared commits', '2')
    .option('--output <format>', 'Output format (text|json|csv)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('CodeCommand');
      try {
        screen.printLine('👥 Calculating developer pairing index...');
        const config = command.getConfiguration();
        const pairingService = PairingFactory.create(
          config,
          logger,
          new TimeZoneProvider(config.timezone)
        );
        const pairing = await pairingService.getPairingIndex({
          startDate: options.startDate,
          endDate: options.endDate,
          minShared: options.minShared ? Number(options.minShared) : undefined,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify({ pairingIndex: pairing }, null, 2));
        } else {
          screen.printLine('\n\n=== Developer Pairing Index ===\n');
          screen.printLine(`Min Shared Commits: ${options.minShared}`);
          screen.printLine(`Pairing Index: ${pairing.pairingIndexPercentage ?? 0}%`);
          screen.printLine(`Total Commits: ${pairing.totalAnalyzedCommits ?? 0}`);
          screen.printLine(`Paired Commits: ${pairing.pairedCommits ?? 0}`);
        }
      } catch (error) {
        logger.error('Failed to calculate pairing index', error);
        process.exit(1);
      }
    });
}

function parseTestSmellLanguage(value?: string): TestSmellLanguage | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if (!(TEST_SMELL_LANGUAGES as readonly string[]).includes(normalized)) {
    throw new Error(`language must be one of: ${TEST_SMELL_LANGUAGES.join(', ')}`);
  }

  return normalized as TestSmellLanguage;
}

function parseTestSmellFramework(value?: string): TestSmellFramework | undefined {
  if (!value) {
    return undefined;
  }

  const normalized = value.toLowerCase();
  if (!(TEST_SMELL_FRAMEWORKS as readonly string[]).includes(normalized)) {
    throw new Error(`framework must be one of: ${TEST_SMELL_FRAMEWORKS.join(', ')}`);
  }

  return normalized as TestSmellFramework;
}

function parseAuthors(authors?: string): string[] | undefined {
  const parsed = authors
    ?.split(',')
    .map((author) => author.trim())
    .filter(Boolean);

  return parsed && parsed.length > 0 ? parsed : undefined;
}

type TestSmellsReport = Awaited<ReturnType<TestSmellsService['detectTestSmells']>>;

function formatPercent(value: number): string {
  return Number.isNaN(value) ? 'n/a' : `${value.toFixed(2)}%`;
}

export function formatOneToOneTestFilesReport(
  report: DetectionReport<ProductionFileTestMapping>
): string {
  const summary = report.summary ?? {};
  const totalProductionFiles = Number(summary.totalProductionFiles ?? report.total);
  const totalTestFiles = Number(summary.totalTestFiles ?? 0);
  const oneToOnePairs = Number(summary.oneToOnePairs ?? report.matchedCount);
  const oneToOnePercent =
    typeof summary.oneToOnePercent === 'number' ? summary.oneToOnePercent : report.matchPercent;
  const productionFilesWithoutTests = Number(summary.productionFilesWithoutTests ?? 0);
  const productionFilesWithMultipleTests = Number(summary.productionFilesWithMultipleTests ?? 0);
  const orphanTestFileCount = Number(summary.orphanTestFileCount ?? 0);
  const orphanTestFiles = Array.isArray(summary.orphanTestFiles)
    ? summary.orphanTestFiles.filter((file): file is string => typeof file === 'string')
    : [];
  const testFilesPerProductionFile = Number(summary.testFilesPerProductionFile ?? 0);
  const lines: string[] = [
    '1:1 Test File Mapping:',
    '',
    `Production files: ${totalProductionFiles}`,
    `Test files: ${totalTestFiles}`,
    `1:1 production-to-test pairs: ${oneToOnePairs}`,
    `1:1 proportion: ${formatPercent(oneToOnePercent)}`,
    `Production files without tests: ${productionFilesWithoutTests}`,
    `Production files with multiple tests: ${productionFilesWithMultipleTests}`,
    `Orphan test files: ${orphanTestFileCount}`,
    `Test files per production file: ${testFilesPerProductionFile.toFixed(2)}`,
    '',
    'Production files with exactly one test file:',
  ];

  if (report.matchedCount === 0) {
    lines.push('  None');
  } else {
    for (const match of report.matched) {
      lines.push(`  - ${match.item.productionFile} -> ${match.item.testFiles[0]}`);
    }
  }

  lines.push('', 'Production files without or with multiple tests:');
  if (report.unmatchedCount === 0) {
    lines.push('  None');
  } else {
    for (const item of report.unmatched) {
      if (item.testFileCount === 0) {
        lines.push(`  - ${item.productionFile}: no test files`);
      } else {
        lines.push(
          `  - ${item.productionFile}: ${item.testFileCount} test files (${item.testFiles.join(', ')})`
        );
      }
    }
  }

  if (orphanTestFiles.length > 0) {
    lines.push('', 'Orphan test files:');
    for (const file of orphanTestFiles) {
      lines.push(`  - ${file}`);
    }
  }

  return lines.join('\n');
}

function renderTestSmellsReport(screen: Screen, report: TestSmellsReport, output: string): void {
  if (output === 'json') {
    screen.printLine(JSON.stringify(report, null, 2));
    return;
  }

  const summary = report.summary ?? {};
  const filesAnalyzed = Number(summary.filesAnalyzed ?? 0);
  const failedFiles = Number(summary.failedFiles ?? 0);
  const testsAnalyzed = Number(summary.testsAnalyzed ?? 0);
  const testsWithSmells = Number(summary.testsWithSmells ?? 0);
  const smellCount = Number(summary.smellCount ?? 0);
  const smellsPerTest = Number(summary.smellsPerTest ?? 0);
  const smellCounts =
    summary.smellCounts && typeof summary.smellCounts === 'object'
      ? (summary.smellCounts as Record<string, number>)
      : {};

  screen.heading('Test Smells');
  screen.keyValue('Files analyzed', filesAnalyzed);
  screen.keyValue('Failed files', failedFiles);
  screen.keyValue('Tests analyzed', testsAnalyzed);
  screen.keyValue('Tests with smells', testsWithSmells);
  screen.keyValue('Test smells', smellCount);
  screen.keyValue('Smells per test', smellsPerTest.toFixed(2));

  const detectedTypes = Object.entries(smellCounts)
    .filter(([, count]) => count > 0)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));

  if (detectedTypes.length > 0) {
    screen.printLine('\nSmells by type:');
    detectedTypes.forEach(([name, count]) => {
      screen.printLine(`- ${name}: ${count}`);
    });
  }

  if (report.matchedCount > 0) {
    screen.printLine('\nTests with smells:');
    report.matched.forEach((match) => {
      screen.printLine(
        `- ${match.item.filePath}: ${match.item.testName} [${match.item.smells
          .map((smell) => smell.name)
          .join(', ')}]`
      );
    });
  }
}
