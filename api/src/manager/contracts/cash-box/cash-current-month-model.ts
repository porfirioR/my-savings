export class CashCurrentMonthPaymentModel {
  constructor(
    public id: string,
    public memberName: string,
    public amount: number,
    public isPaid: boolean,
    public paidAt: string | null,
  ) {}
}

/**
 * Live picture of the active rueda's latest generated month. Unlike the ledger
 * balance, payments count as soon as they are marked paid, and the loan is
 * only discounted once the month is fully collected.
 */
export class CashCurrentMonthModel {
  constructor(
    public ruedaId: string,
    public month: number,
    public year: number,
    /** True once every payment of the month is paid (the loan is then discounted). */
    public isClosed: boolean,
    /** Cash left before this month's movements. */
    public openingBalance: number,
    /** Payments of the month already received. */
    public collectedAmount: number,
    /** Payments of the month still to be received. */
    public pendingAmount: number,
    /** Net of the month's other movements (parallel loans, replacements, adjustments). */
    public otherMovementsNet: number,
    public loanAmount: number,
    public loanMemberName: string | null,
    /** Money physically in the box right now. */
    public cashNow: number,
    /** What is still missing to hand over the loan (0 when reached or closed). */
    public missingForLoan: number,
    /** What will be left once everyone pays and the loan is handed over. */
    public projectedBalance: number,
    public payments: CashCurrentMonthPaymentModel[],
  ) {}
}
