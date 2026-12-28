export interface CashBalance {
  totalIn: number;
  totalOut: number;
  balance: number;
}

export interface CashCurrentMonthPayment {
  id: string;
  memberName: string;
  amount: number;
  isPaid: boolean;
  paidAt: string | null;
}

/** Live state of the active rueda's latest generated month. */
export interface CashCurrentMonth {
  ruedaId: string;
  month: number;
  year: number;
  isClosed: boolean;
  openingBalance: number;
  collectedAmount: number;
  pendingAmount: number;
  otherMovementsNet: number;
  loanAmount: number;
  loanMemberName: string | null;
  cashNow: number;
  missingForLoan: number;
  projectedBalance: number;
  payments: CashCurrentMonthPayment[];
}

export interface CashMovement {
  id: string;
  groupId: string;
  type: 'in' | 'out';
  sourceType: 'automatic' | 'manual';
  category: string;
  amount: number;
  description?: string;
  month: number;
  year: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMovementRequest {
  type: 'in' | 'out';
  amount: number;
  description: string;
  category?: string;
  month: number;
  year: number;
}

export interface UpdateMovementRequest {
  type: 'in' | 'out';
  amount: number;
  description: string;
  category: string;
  month: number;
  year: number;
}
