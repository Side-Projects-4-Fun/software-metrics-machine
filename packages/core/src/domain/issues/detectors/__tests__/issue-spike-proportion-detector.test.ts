import { describe, expect, it } from 'vitest';
import { IssueSpikeProportionDetector } from '../issue-spike-proportion-detector';
import { IssueBuilder } from '../../../../test/domain/domain-builders';

describe('IssueSpikeProportionDetector', () => {
  it('classifies issues whose title contains spike as spikes', () => {
    const detector = new IssueSpikeProportionDetector();
    const spike = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Spike: evaluate cache library')
      .build();
    const feature = new IssueBuilder()
      .withId('2')
      .withKey('PROJ-2')
      .withTitle('Add checkout flow')
      .build();

    const report = detector.detect([spike, feature]);

    expect(report.total).toBe(2);
    expect(report.matchedCount).toBe(1);
    expect(report.unmatchedCount).toBe(1);
    expect(report.matchPercent).toBe(50);
    expect(report.matched[0].item).toBe(spike);
    expect(report.matched[0].evidence.details).toMatchObject({
      field: 'title',
      title: 'Spike: evaluate cache library',
    });
    expect(report.matched[0].evidence.captures).toEqual({ spike: 'Spike' });
    expect(report.summary).toMatchObject({
      spikeTickets: 1,
      nonSpikeTickets: 1,
      totalTickets: 2,
    });
  });

  it('matches spike case-insensitively anywhere in the title', () => {
    const detector = new IssueSpikeProportionDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Investigation SPIKE for payment gateway')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(1);
    expect(report.matchPercent).toBe(100);
  });

  it('does not match spike inside another word', () => {
    const detector = new IssueSpikeProportionDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Fix spikey rendering')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
    expect(report.unmatchedCount).toBe(1);
  });

  it('checks the title only and ignores the description', () => {
    const detector = new IssueSpikeProportionDetector();
    const issue = new IssueBuilder()
      .withId('1')
      .withKey('PROJ-1')
      .withTitle('Add checkout flow')
      .withDescription('Spike idea for checkout')
      .build();

    const report = detector.detect([issue]);

    expect(report.matchedCount).toBe(0);
  });

  it('computes the spike share across the tickets', () => {
    const detector = new IssueSpikeProportionDetector();
    const issues = [
      new IssueBuilder().withId('1').withTitle('Spike: cache').build(),
      new IssueBuilder().withId('2').withTitle('Add cart').build(),
      new IssueBuilder().withId('3').withTitle('Spike: auth').build(),
      new IssueBuilder().withId('4').withTitle('Fix checkout').build(),
    ];

    const report = detector.detect(issues);

    expect(report.total).toBe(4);
    expect(report.matchedCount).toBe(2);
    expect(report.matchPercent).toBe(50);
  });

  it('returns an empty report when there are no issues', () => {
    const detector = new IssueSpikeProportionDetector();

    const report = detector.detect([]);

    expect(report.total).toBe(0);
    expect(report.matchedCount).toBe(0);
    expect(Number.isNaN(report.matchPercent)).toBe(true);
    expect(report.summary).toMatchObject({
      spikeTickets: 0,
      nonSpikeTickets: 0,
      totalTickets: 0,
    });
  });
});
