import type { CatalogMetricId } from './metric-catalog';

const SONARQUBE_METRIC_DEFINITIONS = {
  label: 'SonarSource — SonarQube Server metric definitions',
  url: 'https://docs.sonarsource.com/sonarqube-server/user-guide/code-metrics/metrics-definition',
} as const;

export type MetricReferenceTargetOperator = 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'custom';

export interface MetricReferenceTarget {
  readonly operator: MetricReferenceTargetOperator;
  readonly value: number | string;
  readonly description: string;
}

export interface MetricReferenceSource {
  readonly label: string;
  readonly url: string;
}

export interface MetricReference {
  readonly target: MetricReferenceTarget;
  readonly sources: readonly MetricReferenceSource[];
}

export const METRIC_REFERENCES = {
  'code-pairing-index': {
    target: { operator: 'gte', value: 30, description: '>= 30% paired commits (SMM convention)' },
    sources: [
      {
        label: 'Williams & Kessler (2002) — Pair Programming Illuminated',
        url: 'https://www.informit.com/store/pair-programming-illuminated-9780201745764',
      },
      {
        label:
          'Hannay et al. (2009) — Information and Software Technology meta-analysis of pair programming effectiveness',
        url: 'https://doi.org/10.1016/j.infsof.2009.02.001',
      },
    ],
  },
  'code-churn': {
    target: {
      operator: 'custom',
      value: 'Consistent, moderate churn (SMM convention)',
      description: 'Consistent, moderate churn (SMM convention)',
    },
    sources: [
      {
        label: 'Nagappan & Ball (2005) — ICSE on relative code churn as defect predictor',
        url: 'https://doi.org/10.1145/1062455.1062514',
      },
      {
        label: 'Hassan (2009) — ICSE on predicting faults using complexity of code changes',
        url: 'https://doi.org/10.1109/ICSE.2009.5070510',
      },
    ],
  },
  'code-entity-churn': {
    target: {
      operator: 'custom',
      value: 'Monitor hotspots (SMM convention)',
      description: 'Monitor hotspots (SMM convention)',
    },
    sources: [
      {
        label:
          'Zimmermann & Nagappan (2008) — ICSE predicting defects using network analysis on dependency graphs',
        url: 'https://doi.org/10.1145/1368088.1368161',
      },
      {
        label: 'Eaddy et al. (2008) — IEEE TSE on crosscutting concerns and defect density',
        url: 'https://doi.org/10.1109/TSE.2008.36',
      },
    ],
  },
  'code-entity-effort': {
    target: {
      operator: 'custom',
      value: 'Distributed effort (SMM convention)',
      description: 'Distributed effort (SMM convention)',
    },
    sources: [
      {
        label: 'Hassan (2009) — ICSE on fault prediction using code change complexity',
        url: 'https://doi.org/10.1109/ICSE.2009.5070510',
      },
      {
        label: 'Mockus & Herbsleb (2002) — ICSE on expertise browser and ownership',
        url: 'https://doi.org/10.1145/581339.581401',
      },
    ],
  },
  'code-entity-ownership': {
    target: {
      operator: 'custom',
      value: 'Shared ownership: no single owner >= 80% (SMM convention)',
      description: 'Shared ownership: no single owner >= 80% (SMM convention)',
    },
    sources: [
      {
        label: 'Bird et al. (2011) — FSE on ownership and software quality',
        url: 'https://doi.org/10.1145/2025113.2025119',
      },
      {
        label:
          'Greiler, Herzig & Czerwonka (2015) — MSR code ownership and software quality replication study',
        url: 'https://doi.org/10.1109/MSR.2015.8',
      },
    ],
  },
  'code-coupling': {
    target: { operator: 'lt', value: 30, description: '< 30% degree (SMM convention)' },
    sources: [
      {
        label: 'Yourdon & Constantine (1979) — Structured Design: coupling and cohesion principles',
        url: 'https://www.amazon.com/dp/0138544719',
      },
      {
        label:
          'El Emam et al. (2001) — JSS prediction of faulty classes using object-oriented design metrics',
        url: 'https://doi.org/10.1016/S0164-1212(00)00086-8',
      },
    ],
  },
  'code-layered-coupling': {
    target: {
      operator: 'lt',
      value: 30,
      description: '< 30% degree across layers (SMM convention)',
    },
    sources: [
      {
        label: 'Yourdon & Constantine (1979) — Structured Design: coupling and cohesion principles',
        url: 'https://www.amazon.com/dp/0138544719',
      },
      {
        label:
          'El Emam et al. (2001) — JSS prediction of faulty classes using object-oriented design metrics',
        url: 'https://doi.org/10.1016/S0164-1212(00)00086-8',
      },
    ],
  },
  'code-big-o': {
    target: {
      operator: 'custom',
      value: 'Review O(n^2+) hotspots (SMM heuristic)',
      description: 'Review O(n^2+) hotspots (SMM heuristic)',
    },
    sources: [
      {
        label: 'Cormen et al. (2022) — Introduction to Algorithms, 4th edition',
        url: 'https://mitpress.mit.edu/9780262046305/introduction-to-algorithms/',
      },
      {
        label: 'Khan Academy — Big-O notation and asymptotic analysis',
        url: 'https://www.khanacademy.org/computing/computer-science/algorithms/asymptotic-notation/a/big-o-notation',
      },
      {
        label: 'NIST Dictionary of Algorithms and Data Structures — big-O notation',
        url: 'https://xlinux.nist.gov/dads/HTML/bigOnotation.html',
      },
    ],
  },
  'code-test-smells': {
    target: { operator: 'lte', value: 0, description: '0 test smells (SMM convention)' },
    sources: [
      {
        label:
          'Silva et al. (2025) — AromaDr: A Language-Independent Tool for Detecting Test Smells (SBES)',
        url: 'https://doi.org/10.5753/sbes.2025.11114',
      },
      {
        label: 'Peruma et al. (2020) — tsDetect: An Open Source Test Smells Detection Tool (FSE)',
        url: 'https://doi.org/10.1145/3368089.3417921',
      },
    ],
  },
  'code-crap': {
    target: {
      operator: 'lt',
      value: 30,
      description: '< 30 (original per-method threshold; SMM applies it per file)',
    },
    sources: [
      {
        label: 'Alberto Savoia — The CRAP metric',
        url: 'https://www.artima.com/weblogs/viewpost.jsp?thread=215899',
      },
      {
        label: 'CRAP4J — Change Risk Analysis and Predictions (archived)',
        url: 'https://code.google.com/archive/p/crap4j',
      },
      {
        label: 'McCabe (1976) — IEEE TSE "A Complexity Measure"',
        url: 'https://doi.org/10.1109/TSE.1976.233837',
      },
    ],
  },
  'pl-deployment-frequency': {
    target: {
      operator: 'custom',
      value: 'On demand (DORA 2023 elite)',
      description: 'On demand (DORA 2023 elite)',
    },
    sources: [
      {
        label:
          'Forsgren, Humble & Kim (2018) — Accelerate: The Science of Lean Software and DevOps',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'DORA — Accelerate State of DevOps Report 2023',
        url: 'https://dora.dev/research/2023/dora-report/',
      },
    ],
  },
  'pl-run-duration': {
    target: { operator: 'lt', value: 10, description: '< 10 min (SMM convention)' },
    sources: [
      {
        label: 'Forsgren et al. (2018) — Accelerate: DORA delivery-performance benchmarks',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'Vasilescu et al. (2015) — ESEC/FSE on CI quality and productivity outcomes',
        url: 'https://doi.org/10.1145/2786805.2786850',
      },
    ],
  },
  'pl-job-duration': {
    target: { operator: 'lt', value: 5, description: '< 5 min (SMM convention)' },
    sources: [
      {
        label: 'Forsgren et al. (2018) — Accelerate: DORA delivery-performance benchmarks',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'Hilton et al. (2016) — ASE on continuous integration usage, costs, and benefits',
        url: 'https://doi.org/10.1145/2970276.2970358',
      },
    ],
  },
  'pl-jobs-summary': {
    target: {
      operator: 'custom',
      value: '0 reruns (SMM convention)',
      description: '0 reruns (SMM convention)',
    },
    sources: [
      {
        label: 'Eck et al. (2019) — ESEC/FSE understanding flaky tests: the developer perspective',
        url: 'https://doi.org/10.1145/3338906.3338945',
      },
      {
        label: 'Luo et al. (2014) — FSE empirical analysis of flaky tests',
        url: 'https://doi.org/10.1145/2635868.2635920',
      },
    ],
  },
  'pl-job-status-counts': {
    target: {
      operator: 'custom',
      value: 'No failures (SMM convention)',
      description: 'No failures (SMM convention)',
    },
    sources: [
      {
        label: 'Forsgren et al. (2018) — Accelerate: DORA elite change failure rate 0–15%',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'DORA — Accelerate State of DevOps Report 2021',
        url: 'https://dora.dev/research/2021/dora-report/',
      },
    ],
  },
  'cr-review-time': {
    target: { operator: 'lt', value: 1, description: '< 1 day (SMM convention)' },
    sources: [
      {
        label: 'Forsgren et al. (2018) — Accelerate: DORA delivery-performance benchmarks',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label:
          'Bacchelli & Bird (2013) — ICSE on expectations and challenges of modern code review',
        url: 'https://doi.org/10.1109/ICSE.2013.6606617',
      },
    ],
  },
  'cr-first-comment-time': {
    target: { operator: 'lt', value: 4, description: '< 4 hours (SMM convention)' },
    sources: [
      {
        label:
          'Beller et al. (2014) — MSR modern code reviews in open-source projects: which problems do they fix?',
        url: 'https://doi.org/10.1145/2597073.2597082',
      },
      {
        label: 'Bacchelli & Bird (2013) — ICSE on modern code review expectations',
        url: 'https://doi.org/10.1109/ICSE.2013.6606617',
      },
    ],
  },
  'cr-description-quality': {
    target: { operator: 'gte', value: 60, description: '>= 60 (SMM quality score convention)' },
    sources: [
      {
        label: 'GitHub Docs — About pull request descriptions',
        url: 'https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests',
      },
      {
        label:
          'Bacchelli & Bird (2013) — ICSE on expectations and challenges of modern code review',
        url: 'https://doi.org/10.1109/ICSE.2013.6606617',
      },
    ],
  },
  'cr-volume-by-author': {
    target: {
      operator: 'custom',
      value: 'Balanced distribution (SMM convention)',
      description: 'Balanced distribution (SMM convention)',
    },
    sources: [
      {
        label: 'Avelino et al. (2016) — ICPC novel approach for estimating truck factors',
        url: 'https://doi.org/10.1109/ICPC.2016.7503718',
      },
      {
        label: 'Bird et al. (2011) — FSE on the effects of ownership on software quality',
        url: 'https://doi.org/10.1145/2025113.2025119',
      },
    ],
  },
  'cr-open-time': {
    target: { operator: 'lt', value: 3, description: '< 3 days (SMM convention)' },
    sources: [
      {
        label:
          'Gousios et al. (2015) — ICSE on work practices in pull-based development: integrator perspective',
        url: 'https://doi.org/10.1109/ICSE.2015.55',
      },
      {
        label:
          'Yu et al. (2015) — MSR wait for it: determinants of pull request evaluation latency on GitHub',
        url: 'https://doi.org/10.1109/MSR.2015.42',
      },
    ],
  },
  'cr-summary': {
    target: {
      operator: 'custom',
      value: 'High merge rate (SMM convention)',
      description: 'High merge rate (SMM convention)',
    },
    sources: [
      {
        label:
          'Gousios et al. (2015) — ICSE on work practices in pull-based development: integrator perspective',
        url: 'https://doi.org/10.1109/ICSE.2015.55',
      },
      {
        label: 'Sadowski et al. (2018) — ICSE-SEIP case study on modern code review at Google',
        url: 'https://doi.org/10.1145/3183519.3183525',
      },
      {
        label:
          'Bacchelli & Bird (2013) — ICSE on expectations and challenges of modern code review',
        url: 'https://doi.org/10.1109/ICSE.2013.6606617',
      },
      {
        label:
          'Bosu, Greiler & Bird (2015) — MSR characteristics of useful code reviews at Microsoft',
        url: 'https://doi.org/10.1109/MSR.2015.21',
      },
    ],
  },
  'cr-comments-by-author': {
    target: {
      operator: 'custom',
      value: 'Inclusive participation (SMM convention)',
      description: 'Inclusive participation (SMM convention)',
    },
    sources: [
      {
        label: 'Sadowski et al. (2018) — ICSE-SEIP case study on modern code review at Google',
        url: 'https://doi.org/10.1145/3183519.3183525',
      },
      {
        label:
          'Rigby, German & Storey (2008) — ICSE open source software peer review practices: the Apache server case study',
        url: 'https://doi.org/10.1145/1368088.1368162',
      },
    ],
  },
  'cr-throughput': {
    target: {
      operator: 'custom',
      value: 'Opened ≈ Closed (SMM convention)',
      description: 'Opened ≈ Closed (SMM convention)',
    },
    sources: [
      {
        label:
          'Gousios et al. (2015) — ICSE on work practices in pull-based development: integrator perspective',
        url: 'https://doi.org/10.1109/ICSE.2015.55',
      },
      {
        label: 'Vasilescu et al. (2015) — ESEC/FSE on CI quality and productivity outcomes',
        url: 'https://doi.org/10.1145/2786805.2786850',
      },
    ],
  },
  'sq-reliability-rating': {
    target: { operator: 'custom', value: 'A (Rating 1)', description: 'A (Rating 1)' },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label:
          'Letouzey & Coq (2010) — SQALE analysis model for assessing source-code quality (VALID)',
        url: 'https://doi.org/10.1109/VALID.2010.31',
      },
      {
        label: 'ISO/IEC 25010 — Software product quality model (based on ISO/IEC 9126)',
        url: 'https://iso25000.com/index.php/en/iso-25000-standards/iso-25010',
      },
    ],
  },
  'sq-security-rating': {
    target: { operator: 'custom', value: 'A (Rating 1)', description: 'A (Rating 1)' },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label: 'OWASP Top 10 — Standard vulnerability awareness framework',
        url: 'https://owasp.org/Top10/',
      },
      {
        label:
          'Letouzey & Coq (2010) — SQALE analysis model for assessing source-code quality (VALID)',
        url: 'https://doi.org/10.1109/VALID.2010.31',
      },
    ],
  },
  'sq-maintainability-rating': {
    target: { operator: 'custom', value: 'A (Rating 1)', description: 'A (Rating 1)' },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label:
          'Letouzey & Coq (2010) — SQALE analysis model for assessing source-code quality (VALID)',
        url: 'https://doi.org/10.1109/VALID.2010.31',
      },
      {
        label: 'ISO/IEC 25010 — Software maintainability sub-characteristics model',
        url: 'https://iso25000.com/index.php/en/iso-25000-standards/iso-25010',
      },
    ],
  },
  'sq-duplication-density': {
    target: {
      operator: 'lte',
      value: 3,
      description: '<= 3% (Sonar way new-code threshold; SMM compares overall code)',
    },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label: 'Juergens et al. (2009) — ICSE on "do code clones matter?"',
        url: 'https://doi.org/10.1109/ICSE.2009.5070547',
      },
      {
        label: 'Roy et al. (2009) — Science of Computer Programming on clone detection evaluation',
        url: 'https://doi.org/10.1016/j.scico.2009.02.007',
      },
    ],
  },
  'sq-coverage': {
    target: {
      operator: 'gte',
      value: 80,
      description: '>= 80% (Sonar way new-code threshold; SMM compares overall code)',
    },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label:
          'Mockus, Nagappan & Dinh-Trong (2009) — ESEM on test coverage and post-verification defects',
        url: 'https://doi.org/10.1109/ESEM.2009.5315981',
      },
    ],
  },
  'sq-complexity': {
    target: {
      operator: 'custom',
      value: 'Keep total complexity below an agreed project threshold (SMM convention)',
      description: 'Keep total complexity below an agreed project threshold (SMM convention)',
    },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label: 'McCabe (1976) — IEEE TSE "A Complexity Measure" (origin of cyclomatic complexity)',
        url: 'https://doi.org/10.1109/TSE.1976.233837',
      },
      {
        label: 'McConnell (2004) — Code Complete (routine-level complexity guidance)',
        url: 'https://www.amazon.com/dp/0735619670',
      },
    ],
  },
  'sq-measurements': {
    target: {
      operator: 'custom',
      value: 'Improving trends (SMM convention)',
      description: 'Improving trends (SMM convention)',
    },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label:
          'Letouzey & Coq (2010) — SQALE analysis model for assessing source-code quality (VALID)',
        url: 'https://doi.org/10.1109/VALID.2010.31',
      },
      {
        label: 'Fowler (1999) — Refactoring: Improving the Design of Existing Code',
        url: 'https://www.amazon.com/dp/0201485672',
      },
    ],
  },
  'deployment-frequency': {
    target: {
      operator: 'gte',
      value: 1,
      description: 'At least one deployment per period (SMM convention)',
    },
    sources: [
      {
        label:
          'Forsgren, Humble & Kim (2018) — Accelerate: The Science of Lean Software and DevOps',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'DORA — Accelerate State of DevOps Report 2023',
        url: 'https://dora.dev/research/2023/dora-report/',
      },
    ],
  },
  'lead-time': {
    target: { operator: 'lt', value: 1440, description: '< 1 day (DORA 2023 elite)' },
    sources: [
      {
        label: 'Forsgren et al. (2018) — Accelerate: DORA delivery-performance benchmarks',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'DORA — Accelerate State of DevOps Report 2023',
        url: 'https://dora.dev/research/2023/dora-report/',
      },
    ],
  },
  'pipeline-duration': {
    target: { operator: 'lt', value: 10, description: '< 10 min (SMM convention)' },
    sources: [
      {
        label: 'Forsgren et al. (2018) — Accelerate: DORA delivery-performance benchmarks',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'Vasilescu et al. (2015) — ESEC/FSE on CI quality and productivity outcomes',
        url: 'https://doi.org/10.1145/2786805.2786850',
      },
    ],
  },
  'failure-rate': {
    target: {
      operator: 'lt',
      value: 15,
      description: '< 15% pipeline failure rate (SMM convention)',
    },
    sources: [
      {
        label: 'Forsgren et al. (2018) — Accelerate: DORA elite change failure rate 0–15%',
        url: 'https://itrevolution.com/product/accelerate/',
      },
      {
        label: 'DORA — Accelerate State of DevOps Report 2021',
        url: 'https://dora.dev/research/2021/dora-report/',
      },
    ],
  },
  complexity: {
    target: {
      operator: 'lt',
      value: 1000,
      description: '< 1000 total complexity (SMM convention)',
    },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label: 'McCabe (1976) — IEEE TSE "A Complexity Measure"',
        url: 'https://doi.org/10.1109/TSE.1976.233837',
      },
    ],
  },
  duplication: {
    target: { operator: 'lt', value: 5, description: '< 5% duplicated lines (SMM convention)' },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label: 'Juergens et al. (2009) — ICSE on "do code clones matter?"',
        url: 'https://doi.org/10.1109/ICSE.2009.5070547',
      },
      {
        label: 'Roy et al. (2009) — Science of Computer Programming on clone detection evaluation',
        url: 'https://doi.org/10.1016/j.scico.2009.02.007',
      },
    ],
  },
  coverage: {
    target: {
      operator: 'gte',
      value: 80,
      description: '>= 80% line coverage (Sonar way new-code threshold, adapted to overall code)',
    },
    sources: [
      SONARQUBE_METRIC_DEFINITIONS,
      {
        label:
          'Mockus, Nagappan & Dinh-Trong (2009) — ESEM on test coverage and post-verification defects',
        url: 'https://doi.org/10.1109/ESEM.2009.5315981',
      },
    ],
  },
  'review-time': {
    target: { operator: 'lt', value: 1, description: '< 1 day (SMM convention)' },
    sources: [
      {
        label:
          'Bacchelli & Bird (2013) — ICSE on expectations and challenges of modern code review',
        url: 'https://doi.org/10.1109/ICSE.2013.6606617',
      },
    ],
  },
  'review-participation': {
    target: { operator: 'gte', value: 3, description: '>= 3 active reviewers (SMM convention)' },
    sources: [
      {
        label: 'Sadowski et al. (2018) — ICSE-SEIP case study on modern code review at Google',
        url: 'https://doi.org/10.1145/3183519.3183525',
      },
    ],
  },
  'pair-programming': {
    target: { operator: 'gte', value: 30, description: '>= 30% paired commits (SMM convention)' },
    sources: [
      {
        label: 'Williams & Kessler (2002) — Pair Programming Illuminated',
        url: 'https://www.informit.com/store/pair-programming-illuminated-9780201745764',
      },
      {
        label:
          'Hannay et al. (2009) — Information and Software Technology meta-analysis of pair programming effectiveness',
        url: 'https://doi.org/10.1016/j.infsof.2009.02.001',
      },
    ],
  },
  'knowledge-distribution': {
    target: {
      operator: 'gte',
      value: 60,
      description: '>= 60% knowledge distribution (SMM convention)',
    },
    sources: [
      {
        label: 'Bird et al. (2011) — FSE on ownership and software quality',
        url: 'https://doi.org/10.1145/2025113.2025119',
      },
    ],
  },
  coupling: {
    target: {
      operator: 'lt',
      value: 10,
      description: '< 10 average coupling degree (SMM convention)',
    },
    sources: [
      {
        label: 'Yourdon & Constantine (1979) — Structured Design: coupling and cohesion principles',
        url: 'https://www.amazon.com/dp/0138544719',
      },
      {
        label:
          'El Emam et al. (2001) — JSS prediction of faulty classes using object-oriented design metrics',
        url: 'https://doi.org/10.1016/S0164-1212(00)00086-8',
      },
    ],
  },
  ownership: {
    target: { operator: 'lt', value: 40, description: '< 40% top-owner share (SMM convention)' },
    sources: [
      {
        label: 'Bird et al. (2011) — FSE on ownership and software quality',
        url: 'https://doi.org/10.1145/2025113.2025119',
      },
    ],
  },
  components: {
    target: {
      operator: 'custom',
      value: 'Track component count trend (SMM convention)',
      description: 'Track component count trend (SMM convention)',
    },
    sources: [
      {
        label: 'ISO/IEC 25010 — Software product quality model (based on ISO/IEC 9126)',
        url: 'https://iso25000.com/index.php/en/iso-25000-standards/iso-25010',
      },
    ],
  },
} as const satisfies Partial<Record<CatalogMetricId, MetricReference>>;

export function getMetricReference(id: CatalogMetricId): MetricReference | undefined {
  return METRIC_REFERENCES[id as keyof typeof METRIC_REFERENCES];
}
