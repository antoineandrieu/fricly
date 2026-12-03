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
  });

  it('adds monthly cents without drift', () => {
    const projection = lifeProjection({
      monthlyIncome: 333.33,
      monthlyExpenses: 0,
      currentSavings: 0,
      projectCost: 0,
    });

    expect(projection.withoutEnd).toBe(3999.96);
  });
});
