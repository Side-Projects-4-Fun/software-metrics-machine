import { defaultFilters, parseDashboardFilters } from '@/components/filters/DashboardFilters';
import { issueAPI } from '@/server/api';
import { buildIssueDetectorApiParams, buildIssueMetricsApiParams } from '@/server/utils/apiParams';
import { IssueSummaryCard } from '@/components/charts/issues/IssueSummaryCard';
import { IssueListCard } from '@/components/charts/issues/IssueListCard';
import { IssueDetectionCard } from '@/components/charts/issues/IssueDetectionCard';
import { IssueAuthorProportionCard } from '@/components/charts/issues/IssueAuthorProportionCard';
import { CommitTicketLinkageCard } from '@/components/charts/issues/CommitTicketLinkageCard';
import type {
  CommitTicketReference,
  Issue,
  IssueAuthorProportion,
  IssueDetectionReport,
  IssueMetricsResponse,
} from '@/server/api/issues';

export default async function IssuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseDashboardFilters((await searchParams) ?? {}, defaultFilters);
  let metrics: IssueMetricsResponse | null = null;
  let bddStyle: IssueDetectionReport<Issue> | null = null;
  let authorProportion: IssueDetectionReport<IssueAuthorProportion> | null = null;
  let spikeProportion: IssueDetectionReport<Issue> | null = null;
  let bugRatio: IssueDetectionReport<Issue> | null = null;
  let scopeUpdates: IssueDetectionReport<Issue> | null = null;
  let commitTicketLinkage: IssueDetectionReport<CommitTicketReference> | null = null;
  let error: string | null = null;

  try {
    const metricsParams = buildIssueMetricsApiParams(filters);
    const detectorParams = buildIssueDetectorApiParams(filters);
    const [
      metricsData,
      bddStyleData,
      authorProportionData,
      spikeProportionData,
      bugRatioData,
      scopeUpdatesData,
      commitTicketLinkageData,
    ] = await Promise.all([
      issueAPI.metrics(metricsParams),
      issueAPI.detectBddStyle(detectorParams),
      issueAPI.detectAuthorProportion(detectorParams),
      issueAPI.detectSpikeProportion(detectorParams),
      issueAPI.detectBugRatio(detectorParams),
      issueAPI.detectScopeUpdates(detectorParams),
      issueAPI.detectCommitTicketLinkage(),
    ]);

    metrics = metricsData;
    bddStyle = bddStyleData;
    authorProportion = authorProportionData;
    spikeProportion = spikeProportionData;
    bugRatio = bugRatioData;
    scopeUpdates = scopeUpdatesData;
    commitTicketLinkage = commitTicketLinkageData;
  } catch (err) {
    console.error('Error fetching issue data:', err);
    error = 'Failed to load issue data.';
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div className="text-red-600 text-sm">{error}</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6">
            <IssueSummaryCard data={metrics} />
          </div>
          <div className="grid grid-cols-1 gap-6">
            <IssueListCard
              issues={metrics?.issues ?? []}
              totalIssues={metrics?.totalIssues ?? 0}
            />
          </div>
          <div className="grid grid-cols-2 gap-6">
            <IssueDetectionCard
              title="BDD Style Issues"
              description="Issues whose description follows BDD style with Given, When, and Then clauses."
              metric="issue-bdd-style"
              report={bddStyle}
            />
            <IssueDetectionCard
              title="Bug Ratio"
              description="Proportion of tickets classified as bugs by title or label."
              metric="issue-bug-ratio"
              report={bugRatio}
            />
            <IssueDetectionCard
              title="Spike Proportion"
              description="Proportion of tickets whose title is dedicated to a spike."
              metric="issue-spike-proportion"
              report={spikeProportion}
            />
            <IssueDetectionCard
              title="Scope Updates"
              description="Tickets whose updatedAt timestamp is later than their createdAt timestamp."
              metric="issue-scope-updates"
              report={scopeUpdates}
            />
          </div>
          <div className="grid grid-cols-1 gap-6">
            <IssueAuthorProportionCard report={authorProportion} />
          </div>
          <div className="grid grid-cols-1 gap-6">
            <CommitTicketLinkageCard report={commitTicketLinkage} />
          </div>
        </>
      )}
    </div>
  );
}
