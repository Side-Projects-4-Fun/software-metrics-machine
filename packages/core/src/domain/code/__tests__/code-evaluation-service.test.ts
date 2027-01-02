import { describe, it, expect } from 'vitest';
import { CodeEvaluationService } from '../code-evaluation-service';
import { CodeDashboardDataBuilder } from '../../../test/domain/evaluation-builders';

describe('CodeEvaluationService', () => {
  const service = new CodeEvaluationService();

  describe('evaluate', () => {
    it('returns evaluation with signals and summary', () => {
      const result = service.evaluate(new CodeDashboardDataBuilder().build());
      expect(result.generatedAt).toBeDefined();
      expect(Array.isArray(result.signals)).toBe(true);
      expect(result.signals.length).toBeGreaterThan(0);
      expect(result.summary.totalChurn).toBeGreaterThan(0);
    });

    it('returns insufficient data signals for empty input', () => {
      const result = service.evaluate(new CodeDashboardDataBuilder().withEmpty().build());
      expect(result.signals.length).toBeGreaterThan(0);
      for (const signal of result.signals) {
        expect(signal.metrics).toEqual([]);
        expect(signal.severity).toBe('good');
      }
    });

    it('detects churn hotspot when one file dominates', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const hotspot = result.signals.find((s) => s.id === 'churn_hotspot');
      expect(hotspot).toBeDefined();
      expect(hotspot!.severity).toBe('critical');
    });

    it('detects coupling top with high degree', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const coupling = result.signals.find((s) => s.id === 'coupling_top');
      expect(coupling).toBeDefined();
      expect(coupling!.severity).toBe('critical');
    });

    it('detects coupling burst with many high-coupling pairs', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const burst = result.signals.find((s) => s.id === 'coupling_burst');
      expect(burst).toBeDefined();
      expect(burst!.severity).toBe('warning');
    });

    it('detects ownership concentration', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const conc = result.signals.find((s) => s.id === 'ownership_concentration');
      expect(conc).toBeDefined();
      expect(conc!.severity).toBe('critical');
    });

    it('detects complexity hotspot from CRAP scores', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const complexity = result.signals.find((s) => s.id === 'complexity_hotspot');
      expect(complexity).toBeDefined();
      expect(complexity!.severity).toBe('critical');
    });

    it('detects Big O performance risk', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const bigO = result.signals.find((s) => s.id === 'complexity_big_o');
      expect(bigO).toBeDefined();
      expect(bigO!.severity).toBe('critical');
    });

    it('detects healthy pairing index', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const pairing = result.signals.find((s) => s.id === 'pairing_index');
      expect(pairing).toBeDefined();
      expect(pairing!.severity).toBe('good');
    });

    it('detects pairing concentration', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      const conc = result.signals.find((s) => s.id === 'pairing_concentration');
      expect(conc).toBeDefined();
      expect(conc!.severity).toBe('critical');
    });

    it('builds summary correctly', () => {
      const data = new CodeDashboardDataBuilder().build();
      const result = service.evaluate(data);
      expect(result.summary.totalChurn).toBe(315);
      expect(result.summary.topChurnFile).toBe('src/main.ts');
      expect(result.summary.mostCoupledPair).toContain('src/auth.ts');
      expect(result.summary.mostCoupledPair).toContain('src/db.ts');
    });

    it('all signals have expected structure', () => {
      const result = service.evaluate(new CodeDashboardDataBuilder().build());
      for (const signal of result.signals) {
        expect(signal).toHaveProperty('id');
        expect(signal).toHaveProperty('title');
        expect(signal).toHaveProperty('description');
        expect(['critical', 'warning', 'good']).toContain(signal.severity);
      }
    });
  });
});
