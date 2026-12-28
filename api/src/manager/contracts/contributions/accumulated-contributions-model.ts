export class AccumulatedContributionBreakdownItem {
  constructor(
    public columnId: string,
    public label: string,
    public amount: number,
    /** Only for the active rueda: how the amount is made up through the exit month. */
    public monthlyAmount: number | null = null,
    public months: number | null = null,
    /** Months counted in the amount that are not paid yet. */
    public pendingMonths: { month: number; year: number }[] = [],
  ) {}
}

export class AccumulatedContributionsModel {
  constructor(
    public total: number,
    public breakdown: AccumulatedContributionBreakdownItem[],
  ) {}
}
