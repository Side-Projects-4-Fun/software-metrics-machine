import type { SmmCommand } from './smm-command';
import { IssuesDetectorService } from '@smmachine/core';
import type { CachedIssuesRepository } from '@smmachine/core/domain/issues/issues-repository';
import { IssuesFactory } from '@smmachine/core/domain/issues/factories/issues-factory';
import { TimeZoneProvider } from '@smmachine/core/infrastructure/timezone-provider';

function createIssuesRepository(command: SmmCommand): CachedIssuesRepository {
  const config = command.getConfiguration();
  return IssuesFactory.create(
    config,
    command.getLogger('IssuesCommand'),
    new TimeZoneProvider(config.timezone)
  ).issuesRepository;
}

function providerLabel(provider: string): string {
  if (provider === 'github') {
    return 'GitHub';
  }
  if (provider === 'jira-csv') {
    return 'Jira CSV';
  }
  return 'Jira';
}

function parseLabels(value?: string): string[] | undefined {
  if (!value) {
    return undefined;
  }

  const labels = value
    .split(',')
    .map((label) => label.trim())
    .filter((label) => label.length > 0);

  return labels.length > 0 ? labels : undefined;
}

export function createIssuesCommands(program: SmmCommand): void {
  const issuesGroup = program.subcommand('issues').description('Issue tracker operations');
  const screen = program.getScreen();

  issuesGroup
    .subcommand('fetch')
    .description('Fetch issues from the configured issue tracker')
    .option('--force', 'Force re-fetching issues even if already fetched')
    .option(
      '--update',
      'Incrementally update issues — fetch only newer items and merge with existing cache'
    )
    .option('--start-date <date>', 'Filter issues created on or after this date')
    .option('--end-date <date>', 'Filter issues created on or before this date')
    .option('--status <status>', 'Filter by issue status')
    .option('--label <labels>', 'Filter by comma-separated labels')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('IssuesCommand');
      try {
        const repository = createIssuesRepository(command);
        const provider = providerLabel(repository.provider);

        screen.printLine(`🔄 Fetching issues from ${provider}...`);
        const issues = await repository.getIssues({
          forceRefresh: options.force,
          startDate: options.startDate,
          endDate: options.endDate,
          status: options.status,
          labels: parseLabels(options.label),
          incrementalUpdate: options.update,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(issues, null, 2));
        } else {
          screen.printLine(`\n✅ Fetched ${issues.length || 0} issues from ${provider}`);
        }
      } catch (error) {
        logger.error('Failed to fetch issues', error);
        process.exit(1);
      }
    });

  issuesGroup
    .subcommand('fetch-comments')
    .description('Fetch issue comments for one issue or a creation window')
    .option('--issue <key>', 'Specific issue key to fetch comments for')
    .option('--start-date <date>', 'Comment creation start boundary')
    .option('--end-date <date>', 'Comment creation end boundary')
    .option('--force', 'Force re-fetching comments even if already cached')
    .option('--update', 'Incrementally update comments and merge with existing cache')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('IssuesCommand');
      try {
        const repository = createIssuesRepository(command);
        const provider = providerLabel(repository.provider);

        if (
          repository.provider === 'jira' &&
          !options.issue &&
          !options.startDate &&
          !options.endDate
        ) {
          screen.printLine(
            '⚠️  No --issue or date window given; fetching all comments can be slow on Jira.'
          );
        }

        screen.printLine(`🔄 Fetching comments from ${provider}...`);
        const comments = await repository.getComments({
          issueKey: options.issue,
          startDate: options.startDate,
          endDate: options.endDate,
          forceRefresh: options.force,
          incrementalUpdate: options.update,
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(comments, null, 2));
        } else {
          screen.printLine(`\n✅ Fetched ${comments.length || 0} comments from ${provider}`);
        }
      } catch (error) {
        logger.error('Failed to fetch comments', error);
        process.exit(1);
      }
    });

  const detectGroup = issuesGroup.subcommand('detect').description('Run read-only issue detectors');

  detectGroup
    .subcommand('bdd-style')
    .description('Classify issues by BDD style (Given, When, Then)')
    .option('--start-date <date>', 'Filter issues created on or after this date')
    .option('--end-date <date>', 'Filter issues created on or before this date')
    .option('--status <status>', 'Filter by issue status')
    .option('--label <labels>', 'Filter by comma-separated labels')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('IssuesCommand');
      try {
        const repository = createIssuesRepository(command);
        const detector = new IssuesDetectorService(repository);

        const report = await detector.detectBddStyle({
          startDate: options.startDate,
          endDate: options.endDate,
          status: options.status,
          labels: parseLabels(options.label),
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        screen.heading('BDD Style Issues');
        screen.keyValue('Assessed issues', report.total);
        screen.keyValue('BDD issues', report.matchedCount);
        screen.keyValue('Non-BDD issues', report.unmatchedCount);
        screen.keyValue(
          'BDD share',
          Number.isNaN(report.matchPercent) ? 'n/a' : `${report.matchPercent.toFixed(2)}%`
        );

        if (report.matchedCount > 0) {
          screen.printLine('\nBDD issues:');
          report.matched.forEach((match) => {
            screen.printLine(`- ${match.item.key ?? match.item.id}: ${match.item.title}`);
          });
        }

        if (report.unmatchedCount > 0) {
          screen.printLine('\nNon-BDD issues:');
          report.unmatched.forEach((issue) => {
            screen.printLine(`- ${issue.key ?? issue.id}: ${issue.title}`);
          });
        }
      } catch (error) {
        logger.error('Failed to detect BDD style issues', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('author-proportion')
    .description('Show the proportion of tickets created by each author')
    .option('--start-date <date>', 'Filter issues created on or after this date')
    .option('--end-date <date>', 'Filter issues created on or before this date')
    .option('--status <status>', 'Filter by issue status')
    .option('--label <labels>', 'Filter by comma-separated labels')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('IssuesCommand');
      try {
        const repository = createIssuesRepository(command);
        const detector = new IssuesDetectorService(repository);

        const report = await detector.detectAuthorProportion({
          startDate: options.startDate,
          endDate: options.endDate,
          status: options.status,
          labels: parseLabels(options.label),
        });

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        const totalTickets = report.summary?.totalTickets;
        const unknownAuthorTickets = report.summary?.unknownAuthorTickets;
        const topAuthor = report.summary?.topAuthor;
        const topAuthorPercent = report.summary?.topAuthorPercent;

        screen.heading('Ticket Author Proportion');
        screen.keyValue('Authors', report.total);
        screen.keyValue('Tickets', typeof totalTickets === 'number' ? totalTickets : 0);
        screen.keyValue(
          'Unknown author tickets',
          typeof unknownAuthorTickets === 'number' ? unknownAuthorTickets : 0
        );

        if (typeof topAuthor === 'string' && typeof topAuthorPercent === 'number') {
          screen.keyValue('Top author', `${topAuthor} (${topAuthorPercent.toFixed(2)}%)`);
        }

        screen.printLine('\nAuthors:');
        report.matched.forEach((match) => {
          screen.printLine(
            `- ${match.item.author}: ${match.item.tickets} tickets (${match.item.proportionPercent.toFixed(2)}%)`
          );
        });
      } catch (error) {
        logger.error('Failed to calculate author proportion', error);
        process.exit(1);
      }
    });
}
