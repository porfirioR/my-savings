export class LoanInstallmentModel {
  constructor(
    public installmentNumber: number,
    public month: number,
    public year: number,
    public amount: number,
    /**
     * paid: already paid. pending: not paid yet, but due up to the exit month.
     * remaining: falls after the exit, so it is still owed when leaving.
     */
    public status: 'paid' | 'pending' | 'remaining',
  ) {}
}

export class RemainingLoanBalanceModel {
  constructor(
    public remainingBalance: number,
    public installmentAmount: number,
    public totalInstallments: number,
    public paidInstallments: number,
    public pendingInstallments: number,
    public remainingInstallments: number,
    public installments: LoanInstallmentModel[] = [],
  ) {}
}
