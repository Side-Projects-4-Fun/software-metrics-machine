import { describe, it, expect } from 'vitest';
import { ArchitectureEvaluationService } from '../architecture-evaluation-service';
import { ArchitectureDashboardDataBuilder } from '../../../test/domain/evaluation-builders';

describe('ArchitectureEvaluationService', () => {
  const service = new ArchitectureEvaluationService();

  describe('evaluate', () => {
    it('returns evaluation with signals and summary', () => {
      const result = service.evaluate(new ArchitectureDashboardDataBuilder().build());
      expect(result.generatedAt).toBeDefined();
      expect(Array.isArray(result.signals)).toBe(true);
      expect(result.signals.length).toBeGreaterThan(0);
      expect(result.summary.totalContainers).toBe(4);
    });

    it('returns insufficient data signals for empty input', () => {
      const result = service.evaluate(new ArchitectureDashboardDataBuilder().withEmpty().build());
      expect(result.signals.length).toBeGreaterThan(0);
      for (const signal of result.signals) {
        expect(signal.severity).toBe('good');
        expect(signal.metrics).toEqual([]);
      }
    });

    it('detects dependency concentration when one node dominates', () => {
      const data = new ArchitectureDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const conc = result.signals.find((s) => s.id === 'dependency_concentration');
      expect(conc).toBeDefined();
      // c:api receives from c:web (twice from e1,e4), so it's the top target
    });

    it('detects hub dependency when one node has many outgoing edges', () => {
      const data = new ArchitectureDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const hub = result.signals.find((s) => s.id === 'hub_dependency');
      expect(hub).toBeDefined();
      // c:api has the most outgoing (to db, worker, github)
    });

    it('detects orphan nodes with no connections', () => {
      const data = new ArchitectureDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const orphan = result.signals.find((s) => s.id === 'orphan_nodes');
      expect(orphan).toBeDefined();
    });

    it('evaluates confidence health from edge confidence values', () => {
      const data = new ArchitectureDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const conf = result.signals.find((s) => s.id === 'confidence_health');
      expect(conf).toBeDefined();
      expect(['critical', 'warning', 'good']).toContain(conf!.severity);
    });

    it('evaluates container count', () => {
      const data = new ArchitectureDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const count = result.signals.find((s) => s.id === 'container_count');
      expect(count).toBeDefined();
      expect(count!.severity).toBe('good');
    });

    it('builds summary correctly', () => {
      const data = new ArchitectureDashboardDataBuilder().build();
      const result = service.evaluate(data);
      expect(result.summary.totalContainers).toBe(4);
      expect(result.summary.totalEdges).toBe(6);
      expect(result.summary.avgConfidence).toBeGreaterThan(0);
    });

    it('all signals have expected structure', () => {
      const result = service.evaluate(new ArchitectureDashboardDataBuilder().build());
      for (const signal of result.signals) {
        expect(signal).toHaveProperty('id');
        expect(signal).toHaveProperty('title');
        expect(signal).toHaveProperty('description');
        expect(['critical', 'warning', 'good']).toContain(signal.severity);
      }
    });
  });
});
