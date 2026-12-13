export type ChangeRequestDescriptionQualityResponse = Awaited<
  ReturnType<typeof import('@/server/api/changeRequest').changeRequestAPI.descriptionQuality>
>;

export class ChangeRequestDescriptionQualityBuilder {
  private data: ChangeRequestDescriptionQualityResponse = {
    totalChangeRequests: 10,
    withDescription: 8,
    missingDescription: 2,
    averageScore: 60,
    medianScore: 65,
    averageScoreWithDescription: 75,
    gradeDistribution: { excellent: 2, good: 3, fair: 2, poor: 1, missing: 2 },
    signalCoverage: [
      {
        id: 'length',
        label: 'Description length',
        weight: 20,
        withSignal: 8,
        withoutSignal: 2,
        coverage: 80,
      },
    ],
    byAuthor: [
      {
        author: 'alice',
        changeRequests: 6,
        averageScore: 70,
        missingDescriptions: 1,
        lowQuality: 1,
      },
    ],
    lowestScoring: [
      {
        id: 1,
        number: 1,
        title: 'Add caching layer',
        author: 'alice',
        url: 'https://example.com/change-requests/1',
        score: 20,
        grade: 'poor',
        wordCount: 4,
        characterCount: 24,
        signals: [],
        missingSignals: ['testing'],
      },
    ],
    highestScoring: [],
  };

  withTotalChangeRequests(value: number): this {
    this.data.totalChangeRequests = value;
    return this;
  }

  withDescriptionCount(value: number): this {
    this.data.withDescription = value;
    return this;
  }

  withMissingDescription(value: number): this {
    this.data.missingDescription = value;
    return this;
  }

  withAverageScore(value: number): this {
    this.data.averageScore = value;
    return this;
  }

  withMedianScore(value: number): this {
    this.data.medianScore = value;
    return this;
  }

  withAverageScoreWithDescription(value: number): this {
    this.data.averageScoreWithDescription = value;
    return this;
  }

  withGradeDistribution(
    distribution: ChangeRequestDescriptionQualityResponse['gradeDistribution']
  ): this {
    this.data.gradeDistribution = { ...distribution };
    return this;
  }

  withSignalCoverage(
    coverage: ChangeRequestDescriptionQualityResponse['signalCoverage']
  ): this {
    this.data.signalCoverage = coverage.map((signal) => ({ ...signal }));
    return this;
  }

  withByAuthor(authors: ChangeRequestDescriptionQualityResponse['byAuthor']): this {
    this.data.byAuthor = authors.map((author) => ({ ...author }));
    return this;
  }

  withLowestScoring(
    assessments: ChangeRequestDescriptionQualityResponse['lowestScoring']
  ): this {
    this.data.lowestScoring = assessments.map((assessment) => ({ ...assessment }));
    return this;
  }

  withHighestScoring(
    assessments: ChangeRequestDescriptionQualityResponse['highestScoring']
  ): this {
    this.data.highestScoring = assessments.map((assessment) => ({ ...assessment }));
    return this;
  }

  build(): ChangeRequestDescriptionQualityResponse {
    return {
      ...this.data,
      gradeDistribution: { ...this.data.gradeDistribution },
      signalCoverage: this.data.signalCoverage.map((signal) => ({ ...signal })),
      byAuthor: this.data.byAuthor.map((author) => ({ ...author })),
      lowestScoring: this.data.lowestScoring.map((assessment) => ({ ...assessment })),
      highestScoring: this.data.highestScoring.map((assessment) => ({ ...assessment })),
    };
  }
}
