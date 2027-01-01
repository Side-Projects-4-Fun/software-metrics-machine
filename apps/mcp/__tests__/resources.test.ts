import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createReader: vi.fn(),
}));

vi.mock('../src/metrics-reader', () => ({
  createMcpMetricsReader: mocks.createReader,
}));

const { readResource } = await import('../src/resources');

describe('MCP resources', () => {
  let storeDir: string;
  let originalStoreDataAt: string | undefined;
  let reader: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    originalStoreDataAt = process.env.SMM_STORE_DATA_AT;
    storeDir = await mkdtemp(join(tmpdir(), 'smm-mcp-resources-'));
    process.env.SMM_STORE_DATA_AT = storeDir;

    await writeFile(
      join(storeDir, 'smm_config.json'),
      JSON.stringify({
        projects: [
          {
            github_repository: 'acme/widgets',
            git_provider: 'github',
            github_token: 'secret-token',
            git_repository_location: '/tmp/repo',
          },
        ],
      })
    );

    reader = {
      getFullReport: vi.fn().mockResolvedValue({ kind: 'report' }),
      getEngineeringHealthEvaluation: vi.fn().mockResolvedValue({ kind: 'engineering-health' }),
      getDoraMetrics: vi.fn().mockResolvedValue({ kind: 'dora' }),
      evaluateChangeRequests: vi.fn().mockResolvedValue({ kind: 'evaluation/change-requests' }),
      evaluatePipelines: vi.fn().mockResolvedValue({ kind: 'evaluation/pipelines' }),
      evaluateCode: vi.fn().mockResolvedValue({ kind: 'evaluation/code' }),
      evaluateQuality: vi.fn().mockResolvedValue({ kind: 'evaluation/quality' }),
      evaluateArchitecture: vi.fn().mockResolvedValue({ kind: 'evaluation/architecture' }),
      listBigOFiles: vi.fn().mockResolvedValue({ kind: 'big-o' }),
      healthCheck: vi.fn().mockResolvedValue({ kind: 'health-check' }),
      getArchitectureSummary: vi.fn().mockResolvedValue({ kind: 'architecture/summary' }),
      getPipelineDashboard: vi.fn().mockResolvedValue({ kind: 'pipeline-dashboard' }),
      listSavedFilters: vi.fn().mockResolvedValue({ kind: 'saved-filters' }),
      getSonarqubeMeasurements: vi.fn().mockResolvedValue({ kind: 'sonarqube/measurements' }),
      getSonarqubeMeasurementsHistory: vi
        .fn()
        .mockResolvedValue({ kind: 'sonarqube/measurements/history' }),
      getSonarqubeComponentTree: vi.fn().mockResolvedValue({ kind: 'sonarqube/component-tree' }),
      getSonarqubeComponentTreeHistory: vi
        .fn()
        .mockResolvedValue({ kind: 'sonarqube/component-tree/history' }),
      listArchitectureSnapshots: vi.fn().mockResolvedValue({ kind: 'architecture/snapshots' }),
    };
    mocks.createReader.mockReturnValue(reader);
  });

  afterEach(async () => {
    if (originalStoreDataAt !== undefined) {
      process.env.SMM_STORE_DATA_AT = originalStoreDataAt;
    } else {
      delete process.env.SMM_STORE_DATA_AT;
    }
    await rm(storeDir, { recursive: true, force: true });
  });

  it('reads the static projects and engineering health metric resources', async () => {
    const projects = await readResource('smm://projects');
    const healthMetrics = await readResource('smm://engineering-health/metrics');

    expect(projects.contents[0].text).toContain('"github_repository": "acme/widgets"');
    expect(projects.contents[0].text).toContain('"git_provider": "github"');
    expect(healthMetrics.contents[0].text).toContain('"categories"');
    expect(healthMetrics.contents[0].text).toContain('"delivery"');
  });

  it('returns the redacted project configuration', async () => {
    const result = await readResource('smm://project/acme%2Fwidgets/configuration');

    expect(result.contents[0].text).toContain('"github_repository": "acme/widgets"');
    expect(result.contents[0].text).not.toContain('secret-token');
  });

  it('dispatches every project resource to the matching reader method', async () => {
    expect((await readResource('smm://project/acme%2Fwidgets/report')).contents[0].text).toContain(
      '"kind": "report"'
    );
    expect(
      (await readResource('smm://project/acme%2Fwidgets/engineering-health')).contents[0].text
    ).toContain('"kind": "engineering-health"');
    expect((await readResource('smm://project/acme%2Fwidgets/dora')).contents[0].text).toContain(
      '"kind": "dora"'
    );
    expect(
      (await readResource('smm://project/acme%2Fwidgets/evaluation/change-requests')).contents[0]
        .text
    ).toContain('"kind": "evaluation/change-requests"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/evaluation/pipelines')).contents[0].text
    ).toContain('"kind": "evaluation/pipelines"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/evaluation/code')).contents[0].text
    ).toContain('"kind": "evaluation/code"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/evaluation/quality')).contents[0].text
    ).toContain('"kind": "evaluation/quality"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/evaluation/architecture')).contents[0].text
    ).toContain('"kind": "evaluation/architecture"');
    expect((await readResource('smm://project/acme%2Fwidgets/big-o')).contents[0].text).toContain(
      '"kind": "big-o"'
    );
    expect(
      (await readResource('smm://project/acme%2Fwidgets/health-check')).contents[0].text
    ).toContain('"kind": "health-check"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/architecture/summary')).contents[0].text
    ).toContain('"kind": "architecture/summary"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/architecture/snapshots')).contents[0].text
    ).toContain('"kind": "architecture/snapshots"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/pipeline-dashboard')).contents[0].text
    ).toContain('"kind": "pipeline-dashboard"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/saved-filters')).contents[0].text
    ).toContain('"kind": "saved-filters"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/sonarqube/measurements')).contents[0].text
    ).toContain('"kind": "sonarqube/measurements"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/sonarqube/measurements/history'))
        .contents[0].text
    ).toContain('"kind": "sonarqube/measurements/history"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/sonarqube/component-tree')).contents[0].text
    ).toContain('"kind": "sonarqube/component-tree"');
    expect(
      (await readResource('smm://project/acme%2Fwidgets/sonarqube/component-tree/history'))
        .contents[0].text
    ).toContain('"kind": "sonarqube/component-tree/history"');
  });

  it('rejects unknown resources and unknown projects', async () => {
    await expect(readResource('smm://unknown')).rejects.toThrow('Unknown MCP resource');
    await expect(readResource('smm://project/missing/report')).rejects.toThrow(
      'Unknown project: missing'
    );
  });
});
