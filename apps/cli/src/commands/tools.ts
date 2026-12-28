import * as fs from 'fs';
import { collectSqliteStats, RepositoryFactory } from '@smmachine/core';
import type { SqliteDatabaseStats } from '@smmachine/core';
import type { Screen } from '../screen';
import type { SmmCommand } from './smm-command';
type JsonObject = Record<string, unknown>;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) {
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  }
  if (bytes >= 1024 ** 2) {
    return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }
  return `${bytes} B`;
}

function printSqliteDatabaseStats(report: SqliteDatabaseStats, screen: Screen): void {
  screen.printLine(`Database: ${report.database}`);
  screen.printLine(`File size: ${formatBytes(report.fileSizeBytes)}`);
  screen.printLine('');

  if (report.tables.length === 0) {
    screen.printLine('No rows found.');
    return;
  }

  const nameWidth = Math.max(5, ...report.tables.map((table) => table.name.length));
  screen.printLine(
    `${'Table'.padEnd(nameWidth)}  ${'Rows'.padStart(10)}  ${'Payload'.padStart(12)}`
  );

  for (const table of report.tables) {
    screen.printLine(
      `${table.name.padEnd(nameWidth)}  ${String(table.rows).padStart(10)}  ${formatBytes(
        table.payloadBytes
      ).padStart(12)}`
    );
  }

  for (const table of report.tables) {
    if (table.namespaces.length <= 1) {
      continue;
    }

    screen.printLine('');
    screen.printLine(`Namespaces in ${table.name}`);
    const namespaceWidth = Math.max(...table.namespaces.map((entry) => entry.namespace.length));

    for (const entry of table.namespaces) {
      screen.printLine(
        `  ${entry.namespace.padEnd(namespaceWidth)}  ${String(entry.rows).padStart(
          10
        )}  ${formatBytes(entry.payloadBytes).padStart(12)}`
      );
    }
  }
}

export function createToolsCommands(program: SmmCommand): void {
  const toolsGroup = program.subcommand('tools').description('Utility tools');
  const screen = program.getScreen();

  toolsGroup
    .subcommand('json-merge')
    .description('Merge multiple JSON files into one')
    .option('--input <pattern>', 'Input file pattern (glob)', '*.json')
    .option('--output <file>', 'Output file path', 'merged.json')
    .option('--pretty', 'Pretty print the output JSON')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('ToolsCommand');
      try {
        screen.printLine('🔄 Merging JSON files...');

        const inputPattern = options.input;
        const outputFile = options.output;

        const files = fs.globSync(inputPattern).filter((file) => file !== outputFile);

        if (files.length === 0) {
          screen.printLine(`⚠️  No JSON files found matching pattern: ${inputPattern}`);
          return;
        }

        screen.printLine(`📁 Found ${files.length} JSON files to merge`);

        const merged: JsonObject = {};
        let isArray = false;
        const arrays: unknown[] = [];

        for (const file of files) {
          try {
            const content = fs.readFileSync(file, 'utf-8');
            const data = JSON.parse(content);

            if (Array.isArray(data)) {
              isArray = true;
              arrays.push(...data);
            } else {
              Object.assign(merged, data as JsonObject);
            }

            screen.printLine(`  ✅ Merged: ${file}`);
          } catch (error) {
            screen.printLine(`  ❌ Failed to merge: ${file} - ${error}`);
          }
        }

        const result = isArray ? arrays : merged;
        const output = options.pretty ? JSON.stringify(result, null, 2) : JSON.stringify(result);

        fs.writeFileSync(outputFile, output, 'utf-8');

        screen.printLine(`\n✅ Merged JSON saved to: ${outputFile}`);
        screen.printLine(`   Total items: ${isArray ? arrays.length : Object.keys(merged).length}`);
      } catch (error) {
        logger.error('Failed to merge JSON files', error);
        process.exit(1);
      }
    });

  toolsGroup
    .subcommand('sqlite-stats')
    .description('Inspect SQLite table sizes and payload distribution')
    .option('--path <path>', 'Data directory or smm.sqlite file to inspect')
    .option('--output <format>', 'Output format (text|json)', 'text')
    .actionWithSmm(async (options, command) => {
      const logger = command.getLogger('ToolsCommand');
      try {
        const targetPath =
          typeof options.path === 'string' && options.path.length > 0
            ? options.path
            : RepositoryFactory.getSqliteDatabasePath(command.getConfiguration());
        const reports = collectSqliteStats(targetPath);

        if (options.output === 'json') {
          screen.printLine(
            JSON.stringify(reports.length === 1 ? reports[0] : { databases: reports }, null, 2)
          );
          return;
        }

        reports.forEach((report, index) => {
          if (index > 0) {
            screen.printLine('');
          }
          printSqliteDatabaseStats(report, screen);
        });
      } catch (error) {
        logger.error('Failed to inspect SQLite statistics', error);
        screen.error(
          error instanceof Error ? error.message : 'Failed to inspect SQLite statistics'
        );
        process.exit(1);
      }
    });
}
