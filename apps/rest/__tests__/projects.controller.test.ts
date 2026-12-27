import { describe, expect, it, vi } from 'vitest';
import { FileConfigurationRepository, type SmmProjectConfig } from '@smmachine/core';
import { Logger } from '@smmachine/utils';
import { ProjectsController } from '../src/controllers/projects.controller';

describe('ProjectsController', () => {
  function createController(projects: SmmProjectConfig[]) {
    const configRepo = new FileConfigurationRepository(
      { SMM_STORE_DATA_AT: 'tmp/projects-controller-test' },
      undefined,
      new Logger('test')
    );
    vi.spyOn(configRepo, 'getAllProjects').mockReturnValue(projects);
    const controller = new ProjectsController(configRepo);

    return { controller, configRepo };
  }

  it('maps multiple projects to their github_repository field', () => {
    const { controller } = createController([
      { github_repository: 'org/repo-one' },
      { github_repository: 'org/repo-two' },
    ]);

    const result = controller.getProjects();

    expect(result).toEqual({
      result: [{ github_repository: 'org/repo-one' }, { github_repository: 'org/repo-two' }],
    });
  });

  it('falls back to an empty string when github_repository is missing', () => {
    const { controller } = createController([{ github_repository: undefined }]);

    const result = controller.getProjects();

    expect(result).toEqual({ result: [{ github_repository: '' }] });
  });

  it('returns an empty result when there are no projects', () => {
    const { controller } = createController([]);

    const result = controller.getProjects();

    expect(result).toEqual({ result: [] });
  });
});
