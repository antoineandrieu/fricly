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
}

const HORIZON = 12;

export function lifeProjection(input: LifeProjectionInput): LifeProjection {
  const capacity = cents(input.monthlyIncome) - cents(input.monthlyExpenses);
  let without = cents(input.currentSavings);
  let withProject = without - cents(input.projectCost);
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
  };
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function fromCents(value: number) {
  return value / 100;
}
