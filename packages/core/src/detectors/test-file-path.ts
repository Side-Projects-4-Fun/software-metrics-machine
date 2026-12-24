const TEST_DIRECTORY_SEGMENTS = new Set([
  '__snapshots__',
  '__test__',
  '__tests__',
  'androidtest',
  'e2e',
  'integration-test',
  'integration-tests',
  'integration_test',
  'integration_tests',
  'spec',
  'specs',
  'test',
  'tests',
  'unit-test',
  'unit-tests',
  'unit_test',
  'unit_tests',
]);

const TEST_FILE_PATTERNS: readonly RegExp[] = [
  /\.(?:test|spec)(?:-d)?\.[cm]?[jt]sx?$/i,
  /\.cy\.[cm]?[jt]sx?$/i,
  /^(?:test_.+|.+_(?:test|tests))\.py$/i,
  /^(?:test_.+|.+_(?:test|spec))\.rb$/i,
  /^(?:test_.+|.+_(?:test|spec))\.sh$/i,
  /^.+\.bats$/i,
  /^.+_test\.go$/,
  /^.+_test\.rs$/,
  /^(?:test_.+|.+_test)\.dart$/i,
  /^(?:Test.*|.+(?:Test|Tests|IT|ITCase|Spec))\.(?:java|kt|kts|scala|groovy)$/,
  /^(?:Test.*|.+(?:Test|Tests|Spec|Specs))\.(?:cs|php|swift)$/,
  /^(?:Test.*|.+(?:Test|Tests|Spec))\.(?:c|cc|cpp|cxx)$/,
  /^.+_(?:test|tests|spec)\.(?:c|cc|cpp|cxx)$/i,
  /^.+_test\.exs?$/,
  /^.+\.feature$/i,
];

export function isTestFilePath(filePath?: string): boolean {
  const normalized = normalizeRepositoryFilePath(filePath);
  if (!normalized) {
    return false;
  }

  const segments = normalized.split('/');
  const basename = segments[segments.length - 1];
  const directorySegments = segments.slice(0, -1);

  if (directorySegments.some((segment) => isTestDirectorySegment(segment))) {
    return true;
  }

  return TEST_FILE_PATTERNS.some((pattern) => pattern.test(basename));
}

export function isTestDirectorySegment(segment: string): boolean {
  return TEST_DIRECTORY_SEGMENTS.has(segment.toLowerCase());
}

export function normalizeRepositoryFilePath(filePath?: string): string {
  if (!filePath) {
    return '';
  }

  return filePath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/\/+/g, '/')
    .replace(/^\//, '');
}
