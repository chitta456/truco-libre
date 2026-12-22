import { describe, expect, it } from 'vitest';
import { perfReport, recordAi, startPerfProbe } from './perf';

describe('rendimiento para el reporte', () => {
  it('sin navegador no rompe y dice qué no midió', () => {
    startPerfProbe();
    const r = perfReport();
    expect(r).toContain('toques sin datos');
    expect(r).toContain('desplazar sin datos');
    expect(r).toContain('compu sin datos');
  });

  it('el tiempo de la compu: mediana y máximo de las últimas jugadas', () => {
    for (const ms of [100, 200, 300, 400, 2500]) recordAi(ms);
    expect(perfReport()).toContain('compu p50 300 / máx 2500 ms (5)');
  });

  it('cabe en el límite del servidor (1500 por dato)', () => {
    for (let i = 0; i < 100; i++) recordAi(123456);
    expect(perfReport().length).toBeLessThan(1500);
  });
});
