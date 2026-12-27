import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  CommitTicketLinkageService,
  IssuesDetectorService,
  type Issue,
  type IssuesRepository,
} from '@smmachine/core';
import { IssuesDetectorController } from '../src/controllers/issues-detectors.controller';

const bddIssue: Issue = {
  id: '1',
  key: 'PROJ-1',
  title: 'Login',
  description: 'Given a user When they log in Then they see the dashboard',
  status: 'open',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const plainIssue: Issue = {
  id: '2',
  key: 'PROJ-2',
  title: 'Bug',
  description: 'Plain bug report',
  status: 'open',
  createdAt: '2026-01-02T00:00:00.000Z',
};

describe('IssuesDetectorController', () => {
  function createController(issues: Issue[]) {
    const issuesRepository: IssuesRepository = {
      provider: 'jira',
      getIssues: vi.fn().mockResolvedValue(issues),
      getComments: vi.fn().mockResolvedValue([]),
    };
    const service = new IssuesDetectorService(issuesRepository);
    const linkageService = Object.create(
      CommitTicketLinkageService.prototype
    ) as CommitTicketLinkageService;
    const detectCommitTicketLinkage = vi.fn().mockResolvedValue({
      detectorId: 'issue-commit-ticket-linkage',
    });
    linkageService.detectCommitTicketLinkage = detectCommitTicketLinkage;
    const controller = new IssuesDetectorController(service, linkageService);

    return { controller, issuesRepository, detectCommitTicketLinkage };
  }

  it('runs the bdd-style detector by default', async () => {
    const { controller, issuesRepository } = createController([bddIssue, plainIssue]);

    const report = await controller.detect();

    expect(issuesRepository.getIssues).toHaveBeenCalledWith({
      startDate: undefined,
      endDate: undefined,
      status: undefined,
      labels: undefined,
    });
    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
  });

  it('accepts the issue-bdd-style alias', async () => {
    const { controller } = createController([bddIssue]);

    const report = await controller.detect('issue-bdd-style');

    expect(report.detectorId).toBe('issue-bdd-style');
    expect(report.matchedCount).toBe(1);
  });

  it('rejects an unknown detector', async () => {
    const { controller } = createController([bddIssue]);

    await expect(controller.detect('unknown')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('forwards date, status and label filters', async () => {
    const { controller, issuesRepository } = createController([bddIssue]);

    await controller.detect('bdd-style', '2026-01-01', '2026-01-31', 'open', 'bug, frontend');

    expect(issuesRepository.getIssues).toHaveBeenCalledWith({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: 'open',
      labels: ['bug', 'frontend'],
    });
  });

  it('runs the author-proportion detector', async () => {
    const { controller } = createController([
      { ...bddIssue, author: 'Alice' },
      { ...plainIssue, author: 'Bob' },
    ]);

    const report = await controller.detect('author-proportion');

    expect(report.detectorId).toBe('issue-author-proportion');
    expect(report.matchedCount).toBe(2);
  });

  it('runs the spike-proportion detector', async () => {
    const { controller } = createController([
      { ...bddIssue, title: 'Spike: evaluate cache library' },
      plainIssue,
    ]);

    const report = await controller.detect('spike-proportion');

    expect(report.detectorId).toBe('issue-spike-proportion');
    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
  });

  it('runs the bug-ratio detector', async () => {
    const { controller } = createController([bddIssue, plainIssue]);

    const report = await controller.detect('bug-ratio');

    expect(report.detectorId).toBe('issue-bug-ratio');
    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
  });

  it('classifies issues with the bug label as bugs', async () => {
    const { controller } = createController([
      { ...bddIssue, title: 'Refine cart logic', labels: ['Bug'] },
      { ...plainIssue, title: 'Add checkout flow' },
    ]);

    const report = await controller.detect('issue-bug-ratio');

    expect(report.detectorId).toBe('issue-bug-ratio');
    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
  });

  it('runs the scope-updates detector', async () => {
    const { controller } = createController([
      { ...bddIssue, updatedAt: '2026-01-15T00:00:00.000Z' },
      plainIssue,
    ]);

    const report = await controller.detect('scope-updates');

    expect(report.detectorId).toBe('issue-scope-updates');
    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
  });

  it('accepts the issue-scope-updates catalog id', async () => {
    const { controller } = createController([
      { ...bddIssue, updatedAt: '2026-01-15T00:00:00.000Z' },
      plainIssue,
    ]);

    const report = await controller.detect('issue-scope-updates');

    expect(report.detectorId).toBe('issue-scope-updates');
    expect(report.matchedCount).toBe(1);
  });

  it('runs the commit-ticket-linkage detector', async () => {
    const { controller, detectCommitTicketLinkage } = createController([bddIssue]);

    const report = await controller.detect('commit-ticket-linkage');

    expect(report.detectorId).toBe('issue-commit-ticket-linkage');
    expect(detectCommitTicketLinkage).toHaveBeenCalledTimes(1);
  });

  it('accepts the issue-commit-ticket-linkage catalog id', async () => {
    const { controller, detectCommitTicketLinkage } = createController([bddIssue]);

    const report = await controller.detect('issue-commit-ticket-linkage');

    expect(report.detectorId).toBe('issue-commit-ticket-linkage');
    expect(detectCommitTicketLinkage).toHaveBeenCalledTimes(1);
  });
});
