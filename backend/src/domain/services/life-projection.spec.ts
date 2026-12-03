import { lifeProjection } from './life-projection';

describe('life projection', () => {
  it('compares twelve months without a project and with one paid today', () => {
    const projection = lifeProjection({
      monthlyIncome: 3000,
      monthlyExpenses: 2000,
      currentSavings: 5000,
      projectCost: 8000,
    });

    expect(projection.monthlyCapacity).toBe(1000);
    expect(projection.months).toHaveLength(13);
    expect(projection.months[0]).toEqual({ month: 0, without: 5000, with: -3000 });
    expect(projection.months[3]).toEqual({ month: 3, without: 8000, with: 0 });
    expect(projection.withoutEnd).toBe(17000);
    expect(projection.withEnd).toBe(9000);
    expect(projection.shortfallMonth).toBe(0);
    expect(projection.independence).toEqual({ target: 600000, withoutMonths: 595, withMonths: 603 });
  });

  it('names the later month where spending more than income crosses zero', () => {
    const projection = lifeProjection({
      monthlyIncome: 1000,
      monthlyExpenses: 1500,
      currentSavings: 1000,
      projectCost: 0,
    });

    expect(projection.monthlyCapacity).toBe(-500);
    expect(projection.months[2]).toEqual({ month: 2, without: 0, with: 0 });
    expect(projection.shortfallMonth).toBe(3);
    expect(projection.withEnd).toBe(-5000);
    expect(projection.independence).toEqual({ target: 450000, withoutMonths: null, withMonths: null });
  });

  it('keeps a zero capacity and a zero balance as real zeroes', () => {
    const projection = lifeProjection({
      monthlyIncome: 333.33,
      monthlyExpenses: 333.33,
      currentSavings: 0,
      projectCost: 0,
    });

    expect(projection.monthlyCapacity).toBe(0);
    expect(projection.withoutEnd).toBe(0);
    expect(projection.withEnd).toBe(0);
    expect(projection.shortfallMonth).toBeNull();
    expect(projection.independence).toEqual({ target: 99999, withoutMonths: null, withMonths: null });
  });

  it('adds monthly cents without drift', () => {
    const projection = lifeProjection({
      monthlyIncome: 333.33,
      monthlyExpenses: 0,
      currentSavings: 0,
      projectCost: 0,
    });

    expect(projection.withoutEnd).toBe(3999.96);
    expect(projection.independence.target).toBeNull();
  });

  it('counts independence as already reached, or one month later when a partial month remains', () => {
    const reached = lifeProjection({
      monthlyIncome: 0,
      monthlyExpenses: 100,
      currentSavings: 30000,
      projectCost: 0,
    });
    expect(reached.independence).toEqual({ target: 30000, withoutMonths: 0, withMonths: 0 });

    const partial = lifeProjection({
      monthlyIncome: 250,
      monthlyExpenses: 100,
      currentSavings: 29900,
      projectCost: 0,
    });
    expect(partial.independence.withoutMonths).toBe(1);
  });
});
