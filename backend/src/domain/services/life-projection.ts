export interface LifeProjectionInput {
  monthlyIncome: number;
  monthlyExpenses: number;
  currentSavings: number;
  projectCost: number;
}

export interface LifeProjectionMonth {
  month: number;
  without: number;
  with: number;
}

export interface LifeProjection {
  monthlyCapacity: number;
  months: LifeProjectionMonth[];
  withoutEnd: number;
  withEnd: number;
  shortfallMonth: number | null;
  independence: {
    target: number | null;
    withoutMonths: number | null;
    withMonths: number | null;
  };
}

const HORIZON = 12;

export function lifeProjection(input: LifeProjectionInput): LifeProjection {
  const capacity = cents(input.monthlyIncome) - cents(input.monthlyExpenses);
  const savings = cents(input.currentSavings);
  const expenses = cents(input.monthlyExpenses);
  let without = savings;
  let withProject = savings - cents(input.projectCost);
  const target = expenses === 0 ? null : expenses * 300;
  let shortfallMonth: number | null = null;
  const months: LifeProjectionMonth[] = [];

  for (let month = 0; month <= HORIZON; month += 1) {
    if (month > 0) {
      without += capacity;
      withProject += capacity;
    }
    if (shortfallMonth === null && withProject < 0) shortfallMonth = month;
    months.push({ month, without: fromCents(without), with: fromCents(withProject) });
  }

  return {
    monthlyCapacity: fromCents(capacity),
    months,
    withoutEnd: fromCents(without),
    withEnd: fromCents(withProject),
    shortfallMonth,
    independence: {
      target: target === null ? null : fromCents(target),
      withoutMonths: target === null ? null : monthsToTarget(savings, capacity, target),
      withMonths: target === null ? null : monthsToTarget(savings - cents(input.projectCost), capacity, target),
    },
  };
}

function monthsToTarget(start: number, capacity: number, target: number) {
  if (start >= target) return 0;
  if (capacity <= 0) return null;
  return Math.ceil((target - start) / capacity);
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function fromCents(value: number) {
  return value / 100;
}
