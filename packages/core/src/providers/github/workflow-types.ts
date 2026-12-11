import type { PipelineRun } from '../../domain';
import type { WorkflowJobJsonResponse, WorkflowJsonResponse } from './github-response-types';

export type GitHubWorkflowFilters = { rawFilters?: string; created?: string; byDay?: boolean };
export type GitHubWorkflowResponse = { runs: WorkflowJsonResponse[]; hasNext: boolean };
export type GitHubWorkflowJobFilters = {
  rawFilters?: string;
  filter?: 'latest' | 'all';
};
export type GitHubWorkflowJobResponse = { jobs: WorkflowJobJsonResponse[]; hasNext: boolean };

export interface GithubWorkflowClient {
  fetchWorkflows(options?: GitHubWorkflowFilters): Promise<PipelineRun[]>;

  fetchWorkflowRunsPage(
    page: number,
    perPage?: number,
    options?: GitHubWorkflowFilters
  ): Promise<GitHubWorkflowResponse>;
}

export interface GithubWorkflowJobClient {
  fetchJobsPage(
    runId: string,
    page: number,
    perPage?: number,
    options?: GitHubWorkflowJobFilters
  ): Promise<GitHubWorkflowJobResponse>;
}
