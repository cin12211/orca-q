import { describe, expect, it } from 'vitest';
import {
  calculateAll,
  evaluateExpression,
} from '~/server/infrastructure/agent/renderers/calculate';
import { buildChartResult } from '~/server/infrastructure/agent/renderers/chart';
import { getTimeInfo } from '~/server/infrastructure/agent/renderers/time';

describe('evaluateExpression', () => {
  it('follows precedence and the helper functions', () => {
    expect(evaluateExpression('2 + 3 * 4 ^ 2')).toBe(50);
    expect(evaluateExpression('round(10 / 3, 2)')).toBe(3.33);
    expect(evaluateExpression('percent(25, 200)')).toBe(12.5);
    expect(evaluateExpression('avg(1, 2, 3, 6)')).toBe(3);
    expect(evaluateExpression('-2 ^ 2')).toBe(-4);
  });

  it('reports errors per expression instead of throwing', () => {
    const [ok, bad, unknown] = calculateAll(['1/4', '1/0', 'alert(1)']);
    expect(ok!.result).toBe(0.25);
    expect(bad!.error).toBeTruthy();
    expect(unknown!.error).toBeTruthy();
  });
});

describe('getTimeInfo', () => {
  const now = new Date('2026-12-20T18:30:00Z');

  it('works in the given zone, weeks starting on Monday', () => {
    const info = getTimeInfo(
      { timeZone: 'Asia/Ho_Chi_Minh', ranges: ['this_week', 'last_month'] },
      now
    );
    // 01:30 on Monday 21 December in Ho Chi Minh City.
    expect(info.date).toBe('2026-12-21');
    expect(info.dayOfWeek).toBe('Monday');
    expect(info.ranges.this_week).toEqual({
      start: '2026-12-21',
      end: '2026-12-28',
    });
    expect(info.ranges.last_month).toEqual({
      start: '2026-11-01',
      end: '2026-12-01',
    });
  });

  it('shifts a reference date', () => {
    const info = getTimeInfo(
      { timeZone: 'UTC', reference: '2026-03-31', shift: { months: -1 } },
      now
    );
    expect(info.date).toBe('2026-02-28');
    expect(info.isNow).toBe(false);
  });
});

describe('buildChartResult', () => {
  const rows = [
    { month: '2026-01-01', revenue: 10, cost: 4 },
    { month: '2026-02-01', revenue: 12, cost: 5 },
  ];

  it('reads wide rows as one series per value column', () => {
    const chart = buildChartResult(
      { sql: 'select', chartType: 'bar' },
      { columns: ['month', 'revenue', 'cost'], rows }
    );
    expect(chart.xField).toBe('month');
    expect(chart.series.map(series => series.name)).toEqual([
      'revenue',
      'cost',
    ]);
  });

  it('picks a line chart for several measures over dates', () => {
    const chart = buildChartResult(
      { sql: 'select' },
      { columns: ['month', 'revenue', 'cost'], rows }
    );
    expect(chart.chartType).toBe('line');
  });

  it('builds heatmap cells from two categories and a value', () => {
    const chart = buildChartResult(
      {
        sql: 'select',
        chartType: 'heatmap',
        x: 'day',
        y: ['n'],
        series: 'hour',
      },
      {
        columns: ['day', 'hour', 'n'],
        rows: [
          { day: 'Mon', hour: '9', n: 3 },
          { day: 'Tue', hour: '9', n: 5 },
          { day: 'Mon', hour: '10', n: 1 },
        ],
      }
    );
    expect(chart.categories).toEqual(['Mon', 'Tue']);
    expect(chart.yCategories).toEqual(['9', '10']);
    expect(chart.cells).toContainEqual([1, 0, 5]);
  });
});
