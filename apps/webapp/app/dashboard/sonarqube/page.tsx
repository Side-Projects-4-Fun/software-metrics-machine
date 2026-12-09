import { defaultFilters, parseDashboardFilters } from '@/components/filters/DashboardFilters';
import { sonarqubeAPI } from '@/server/api';
import { ensureArray } from '@/server/utils/chartData';
import SonarqubeComplexityHotspotsCard from '@/components/charts/sonarqube/SonarqubeComplexityHotspotsCard';
import { isFileComponent } from '@/components/charts/sonarqube/component-filters';
import SonarqubeComponentTreeTableCard from '@/components/charts/sonarqube/SonarqubeComponentTreeTableCard';
import SonarqubeComponentTreeHistoryCard from '@/components/charts/sonarqube/SonarqubeComponentTreeHistoryCard';
import SonarqubeMeasurementsTabbedCard from '@/components/charts/sonarqube/SonarqubeMeasurementsTabbedCard';
import SonarqubeStatCard from '@/components/charts/sonarqube/SonarqubeStatCard';
import { SonarqubeComponentChartData } from '@/components/charts/sonarqube/types';
import { buildSonarqubeApiParams } from '@/server/utils/apiParams';
import {
  SonarqubeComponentMeasure,
  SonarqubeComponentTreeHistoryEntry,
  SonarqubeEvaluation,
  SonarqubeMeasurement,
  SonarqubeMeasurementHistoryEntry,
} from '@/server/api/sonarqube';
import SonarqubeEvaluationCard from '@/components/charts/sonarqube/SonarqubeEvaluationCard';

type ResultWrapper<Payload> = {
  result: Payload;
};

function unwrapResult<Payload>(data: Payload | ResultWrapper<Payload>): Payload {
  if (typeof data === 'object' && data !== null && 'result' in data) {
    return data.result;
  }
  return data;
}

function metricValue(measures: SonarqubeComponentMeasure['measures'] = [], metric: string): number {
  const measure = measures.find(
    (item) => item.key === metric || item.metric === metric || item.name === metric
  );

  if (!measure) {
    return 0;
  }

  const numeric = Number(measure.value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
}

export default async function SonarqubePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseDashboardFilters((await searchParams) ?? {}, defaultFilters);
  let components: SonarqubeComponentChartData[] = [];
  let mainComponentMeasures: SonarqubeComponentMeasure['measures'] = [];
  let measurements: SonarqubeMeasurement[] = [];
  let measurementHistory: SonarqubeMeasurementHistoryEntry[] = [];
  let componentTreeHistory: SonarqubeComponentTreeHistoryEntry[] = [];
  let evaluation: SonarqubeEvaluation | null = null;

  try {
    const apiParams = buildSonarqubeApiParams(filters);
    const [tree, measResult, historyResult, componentTreeHistoryResult, evaluationResult] =
      await Promise.all([
        sonarqubeAPI.componentTree(apiParams),
        sonarqubeAPI.loadMeasurements(apiParams),
        sonarqubeAPI.loadMeasurementHistory(apiParams),
        sonarqubeAPI.loadComponentTreeHistory(apiParams),
        sonarqubeAPI.evaluate(apiParams),
      ]);
    evaluation = evaluationResult;
    measurements = ensureArray<SonarqubeMeasurement>(
      unwrapResult(measResult as SonarqubeMeasurement[] | ResultWrapper<SonarqubeMeasurement[]>)
    );
    measurementHistory = ensureArray<SonarqubeMeasurementHistoryEntry>(
      unwrapResult(
        historyResult as
          SonarqubeMeasurementHistoryEntry[] | ResultWrapper<SonarqubeMeasurementHistoryEntry[]>
      )
    );
    componentTreeHistory = ensureArray<SonarqubeComponentTreeHistoryEntry>(
      unwrapResult(
        componentTreeHistoryResult as
          SonarqubeComponentTreeHistoryEntry[] | ResultWrapper<SonarqubeComponentTreeHistoryEntry[]>
      )
    );
    const treeData = ensureArray<SonarqubeComponentMeasure>(
      unwrapResult(tree as SonarqubeComponentMeasure[] | ResultWrapper<SonarqubeComponentMeasure[]>)
    );

    if (treeData.length > 0) {
      mainComponentMeasures = treeData[0].measures || [];
    }

    components = treeData.map((component) => ({
      key: component.key || '',
      name: component.name || component.key || 'Unknown',
      type: component.type,
      qualifier: component.qualifier,
      complexity: metricValue(component.measures, 'complexity'),
      cognitiveComplexity: metricValue(component.measures, 'cognitive_complexity'),
      ncloc: metricValue(component.measures, 'ncloc'),
      coverage: metricValue(component.measures, 'coverage'),
      maintainabilityRating: metricValue(component.measures, 'sqale_rating'),
    }));
  } catch (error) {
    console.error('Error fetching sonarqube component tree:', error);
    components = [];
    evaluation = null;
  }

  const reliabilityRating = metricValue(mainComponentMeasures, 'reliability_rating');
  const securityRating = metricValue(mainComponentMeasures, 'security_rating');
  const maintainabilityRating = metricValue(mainComponentMeasures, 'sqale_rating');
  const duplicationDensity = metricValue(mainComponentMeasures, 'duplicated_lines_density');

  const topEntries = filters.topEntries || 20;
  const tableData = [...components]
    .sort((a, b) => b.complexity - a.complexity)
    .slice(0, topEntries);
  const fileTrendData = tableData.filter(isFileComponent);
  const fileTrendKey = fileTrendData.map((item) => item.key).join('|');

  return (
    <div className="space-y-6">
      {evaluation ? (
        <div className="grid grid-cols-1 gap-6">
          <SonarqubeEvaluationCard data={evaluation} />
        </div>
      ) : null}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        <SonarqubeStatCard
          title="Reliability Rating"
          value={reliabilityRating}
          color="#22c55e"
          metric="sq-reliability-rating"
        />
        <SonarqubeStatCard
          title="Security Rating"
          value={securityRating}
          color="#f97316"
          metric="sq-security-rating"
        />
        <SonarqubeStatCard
          title="Maintainability Rating"
          value={maintainabilityRating}
          color="#0ea5e9"
          metric="sq-maintainability-rating"
        />
        <SonarqubeStatCard
          title="Duplication Density"
          value={duplicationDensity}
          color="#f43f5e"
          metric="sq-duplication-density"
        />
      </div>
      <SonarqubeMeasurementsTabbedCard measurements={measurements} history={measurementHistory} />
      <div className="grid grid-cols-1 gap-6">
        <SonarqubeComplexityHotspotsCard data={components} />
      </div>

      <SonarqubeComponentTreeTableCard data={tableData} />
      <SonarqubeComponentTreeHistoryCard
        key={fileTrendKey}
        files={fileTrendData}
        history={componentTreeHistory}
      />
    </div>
  );
}
