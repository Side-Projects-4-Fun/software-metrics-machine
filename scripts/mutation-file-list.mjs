import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [packagePath, baseRef] = process.argv.slice(2);

if (!packagePath || !baseRef) {
  console.error('Usage: node scripts/mutation-file-list.mjs <package-path> <base-ref>');
  process.exit(1);
}

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const packageDir = join(repoRoot, packagePath);

async function readMutatePatterns() {
  const configUrl = pathToFileURL(join(packageDir, 'stryker.config.mjs')).href;
  const { default: config } = await import(configUrl);

  return config.mutate ?? ['**/*.{js,ts}'];
}

function changedFiles() {
  const output = execFileSync(
    'git',
    ['diff', '--name-only', '--relative', '--diff-filter=ACMR', `${baseRef}...HEAD`],
    { cwd: packageDir, encoding: 'utf8' }
  );

  return output.split('\n').filter((file) => file.length > 0);
}

function isMutatable(file, patterns) {
  return patterns.reduce((mutate, pattern) => {
    const negated = pattern.startsWith('!');
    const glob = negated ? pattern.slice(1) : pattern;

    if (!matchesGlob(file, glob)) {
      return mutate;
    }

    return !negated;
  }, false);
}

const patterns = await readMutatePatterns();
const files = changedFiles().filter(
  (file) => existsSync(join(packageDir, file)) && isMutatable(file, patterns)
);

for (const file of files) {
  console.log(file);
}
