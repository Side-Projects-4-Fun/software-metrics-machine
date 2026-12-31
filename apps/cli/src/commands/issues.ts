import type { SmmCommand } from './smm-command';
import { CommitTicketLinkageFactory, IssuesDetectorService } from '@smmachine/core';
import type { IssuesFetchRepository } from '@smmachine/core';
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

function createIssuesFetchRepository(command: SmmCommand): IssuesFetchRepository {
  const config = command.getConfiguration();
  return IssuesFactory.createFetchRepository(
    config,
    command.getLogger('IssuesCommand'),
    new TimeZoneProvider(config.timezone)
  );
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
        const repository = createIssuesFetchRepository(command);
        const provider = providerLabel(repository.provider);

        screen.printLine(`🔄 Fetching issues from ${provider}...`);
        const issues = await repository.fetchIssues({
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
        const repository = createIssuesFetchRepository(command);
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
        const comments = await repository.fetchComments({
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

  detectGroup
    .subcommand('bug-ratio')
    .description('Show the proportion of tickets classified as bugs by title or label')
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

        const report = await detector.detectBugRatio({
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
        const bugTickets = report.summary?.bugTickets;
        const nonBugTickets = report.summary?.nonBugTickets;

        screen.heading('Bug Ticket Ratio');
        screen.keyValue('Tickets', typeof totalTickets === 'number' ? totalTickets : report.total);
        screen.keyValue(
          'Bug tickets',
          typeof bugTickets === 'number' ? bugTickets : report.matchedCount
        );
        screen.keyValue(
          'Non-bug tickets',
          typeof nonBugTickets === 'number' ? nonBugTickets : report.unmatchedCount
        );
        screen.keyValue(
          'Bug ratio',
          Number.isNaN(report.matchPercent) ? 'n/a' : `${report.matchPercent.toFixed(2)}%`
        );

        if (report.matchedCount > 0) {
          screen.printLine('\nBug tickets:');
          report.matched.forEach((match) => {
            screen.printLine(`- ${match.item.key ?? match.item.id}: ${match.item.title}`);
          });
        }
      } catch (error) {
        logger.error('Failed to calculate bug ratio', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('scope-updates')
    .description('Show tickets whose updatedAt timestamp is later than their createdAt timestamp')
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

        const report = await detector.detectScopeUpdates({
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
        const updatedAfterCreation = report.summary?.ticketsUpdatedAfterCreation;
        const notUpdatedAfterCreation = report.summary?.ticketsNotUpdatedAfterCreation;
        const unknownUpdateStatus = report.summary?.unknownUpdateStatusTickets;

        screen.heading('Ticket Updates After Creation');
        screen.keyValue('Tickets', typeof totalTickets === 'number' ? totalTickets : report.total);
        screen.keyValue(
          'Updated after creation',
          typeof updatedAfterCreation === 'number' ? updatedAfterCreation : report.matchedCount
        );
        screen.keyValue(
          'Not updated after creation',
          typeof notUpdatedAfterCreation === 'number' ? notUpdatedAfterCreation : 0
        );
        screen.keyValue(
          'Unknown update status',
          typeof unknownUpdateStatus === 'number' ? unknownUpdateStatus : 0
        );
        screen.keyValue(
          'Updated share',
          Number.isNaN(report.matchPercent) ? 'n/a' : `${report.matchPercent.toFixed(2)}%`
        );

        if (report.matchedCount > 0) {
          screen.printLine('\nUpdated tickets:');
          report.matched.forEach((match) => {
            screen.printLine(`- ${match.item.key ?? match.item.id}: ${match.item.title}`);
            screen.printLine(
              `  Created: ${match.item.createdAt} · Last updated: ${match.item.updatedAt}`
            );
          });
        }
      } catch (error) {
        logger.error('Failed to calculate scope updates', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('commit-ticket-linkage')
    .description('Show the proportion of commits that reference a ticket')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('IssuesCommand');
      try {
        const config = command.getConfiguration();
        const service = CommitTicketLinkageFactory.create(config, logger);
        const report = await service.detectCommitTicketLinkage();

        if (options.output === 'json') {
          screen.printLine(JSON.stringify(report, null, 2));
          return;
        }

        const summary = report.summary ?? {};
        const totalCommits = Number(summary.totalCommits ?? 0);
        const linkedCommits = Number(summary.linkedCommits ?? 0);
        const unlinkedCommits = Number(summary.unlinkedCommits ?? 0);
        const linkedPercent = summary.linkedPercent;
        const ticketLinkCounts =
          summary.ticketLinkCounts && typeof summary.ticketLinkCounts === 'object'
            ? (summary.ticketLinkCounts as Record<string, number>)
            : {};

        screen.heading('Commit Ticket Linkage');
        screen.keyValue('Commits analyzed', totalCommits);
        screen.keyValue('Commits referencing tickets', linkedCommits);
        screen.keyValue('Commits without tickets', unlinkedCommits);
        screen.keyValue(
          'Linked proportion',
          typeof linkedPercent === 'number' && Number.isFinite(linkedPercent)
            ? `${linkedPercent.toFixed(2)}%`
            : 'n/a'
        );

        const ticketEntries = Object.entries(ticketLinkCounts).sort(
          (left, right) => right[1] - left[1] || left[0].localeCompare(right[0])
        );

        if (ticketEntries.length > 0) {
          screen.printLine('\nCommits per ticket:');
          ticketEntries.forEach(([key, count]) => {
            screen.printLine(`- ${key}: ${count}`);
          });
        }

        if (report.matchedCount > 0) {
          screen.printLine('\nCommits referencing tickets:');
          report.matched.forEach((match) => {
            screen.printLine(`- ${match.item.hash} [${match.item.ticketKeys.join(', ')}]`);
          });
        }
      } catch (error) {
        logger.error('Failed to detect commit ticket linkage', error);
        process.exit(1);
      }
    });

  detectGroup
    .subcommand('spike-proportion')
    .description('Show the proportion of tickets whose title is a spike')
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

        const report = await detector.detectSpikeProportion({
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
        const spikeTickets = report.summary?.spikeTickets;
        const nonSpikeTickets = report.summary?.nonSpikeTickets;

        screen.heading('Spike Ticket Proportion');
        screen.keyValue('Tickets', typeof totalTickets === 'number' ? totalTickets : report.total);
        screen.keyValue(
          'Spike tickets',
          typeof spikeTickets === 'number' ? spikeTickets : report.matchedCount
        );
        screen.keyValue(
          'Non-spike tickets',
          typeof nonSpikeTickets === 'number' ? nonSpikeTickets : report.unmatchedCount
        );
        screen.keyValue(
          'Spike share',
          Number.isNaN(report.matchPercent) ? 'n/a' : `${report.matchPercent.toFixed(2)}%`
        );

        if (report.matchedCount > 0) {
          screen.printLine('\nSpike tickets:');
          report.matched.forEach((match) => {
            screen.printLine(`- ${match.item.key ?? match.item.id}: ${match.item.title}`);
          });
        }
      } catch (error) {
        logger.error('Failed to calculate spike proportion', error);
        process.exit(1);
      }
    });
}
