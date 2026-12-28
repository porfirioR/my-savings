import { Injectable } from '@nestjs/common';
import { CashBalanceAccessModel, CashMovementAccessModel } from '../../access/contracts/cash-box';
import {
  CashBalanceModel,
  CashCurrentMonthModel,
  CashCurrentMonthPaymentModel,
  CashMovementModel,
  CreateCashMovementRequest,
} from '../contracts/cash-box';
import { CashBoxAccess, PaymentsAccess, RuedasAccess } from '../../access/data/services';
import { ruedaDisbursementReferenceId, toPeriod } from '../../utility/helpers';

@Injectable()
export class CashBoxManager {
  constructor(
    private readonly cashBoxAccess: CashBoxAccess,
    private readonly paymentsAccess: PaymentsAccess,
    private readonly ruedasAccess: RuedasAccess,
  ) {}

  private mapMovement(a: CashMovementAccessModel): CashMovementModel {
    return new CashMovementModel(
      a.id, a.groupId, a.movementType, a.sourceType, a.category,
      a.amount, a.month, a.year, a.createdAt, a.updatedAt,
      a.description,
    );
  }

  private mapBalance(a: CashBalanceAccessModel): CashBalanceModel {
    return new CashBalanceModel(a.groupId, a.totalIn, a.totalOut, a.balance);
  }

  async getBalance(groupId: string): Promise<CashBalanceModel> {
    return this.mapBalance(await this.cashBoxAccess.getBalance(groupId));
  }

  /**
   * The ledger discounts the loan when the month's list is generated but only
   * adds the collection when everyone has paid, so in between it goes deeply
   * negative. This rebuilds the real cash: payments count as they come in and
   * the loan stays in the box until the month is fully collected.
   */
  async getCurrentMonth(groupId: string): Promise<CashCurrentMonthModel | null> {
    const rueda = await this.ruedasAccess.findActive(groupId);
    if (!rueda) return null;

    const [allPayments, balance, allMovements] = await Promise.all([
      this.paymentsAccess.findByRueda(rueda.id),
      this.cashBoxAccess.getBalance(groupId),
      this.cashBoxAccess.getMovements(groupId),
    ]);
    if (allPayments.length === 0) return null;

    const period = (p: { month: number; year: number }) => toPeriod(p.month, p.year);
    const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + Number(amount), 0);

    const current = Math.max(...allPayments.map(period));
    const payments = allPayments.filter((p) => period(p) === current);
    const { month, year } = payments[0];

    const collected = sum(payments.filter((p) => p.isPaid).map((p) => p.totalAmountDue));
    const pending = sum(payments.filter((p) => !p.isPaid).map((p) => p.totalAmountDue));
    const isClosed = payments.every((p) => p.isPaid);

    // Earlier months left open: what they did collect is not in the ledger either.
    const earlier = allPayments.filter((p) => period(p) < current);
    const openPeriods = new Set(earlier.filter((p) => !p.isPaid).map(period));
    const earlierCollected = sum(
      earlier.filter((p) => p.isPaid && openPeriods.has(period(p))).map((p) => p.totalAmountDue),
    );

    // An exit can be registered in advance; its settlement is not paid until that month.
    const isFutureExit = (m: CashMovementAccessModel) => m.category === 'member_exit' && period(m) > current;
    const movements = allMovements.filter((m) => !isFutureExit(m));

    const disbursementId = ruedaDisbursementReferenceId(rueda.id, month, year);
    const disbursement = movements.find((m) => m.referenceId === disbursementId);
    const slot = rueda.slots?.find((s) => period({ month: s.loanMonth, year: s.loanYear }) === current);
    const loanAmount = Number(disbursement?.amount ?? slot?.loanAmount ?? rueda.loanAmount);

    const net = (list: CashMovementAccessModel[]) =>
      sum(list.map((m) => (m.movementType === 'in' ? Number(m.amount) : -Number(m.amount))));

    const ledger = balance.balance + earlierCollected - net(allMovements.filter(isFutureExit));
    const cashNow = isClosed ? ledger : ledger + collected + Number(disbursement?.amount ?? 0);

    const netSinceCurrent = net(movements.filter((m) => period(m) >= current));
    const openingBalance = ledger - netSinceCurrent;
    const otherMovementsNet = cashNow - openingBalance - collected + (isClosed ? loanAmount : 0);

    return new CashCurrentMonthModel(
      rueda.id,
      month,
      year,
      isClosed,
      openingBalance,
      collected,
      pending,
      otherMovementsNet,
      loanAmount,
      slot?.memberName?.trim() || null,
      cashNow,
      isClosed ? 0 : Math.max(0, loanAmount - cashNow),
      isClosed ? cashNow : cashNow + pending - loanAmount,
      payments.map(
        (p) => new CashCurrentMonthPaymentModel(p.id, p.memberName.trim(), Number(p.totalAmountDue), p.isPaid, p.paidAt),
      ),
    );
  }

  async getMovements(groupId: string, month?: number, year?: number): Promise<CashMovementModel[]> {
    return (await this.cashBoxAccess.getMovements(groupId, month, year)).map(m => this.mapMovement(m));
  }

  async createMovement(req: CreateCashMovementRequest): Promise<CashMovementModel> {
    return this.mapMovement(await this.cashBoxAccess.createMovement(req));
  }

  async updateMovement(
    id: string,
    req: { movementType: 'in' | 'out'; category: string; amount: number; month: number; year: number; description?: string },
  ): Promise<CashMovementModel> {
    return this.mapMovement(await this.cashBoxAccess.updateMovement(id, req));
  }

  async deleteMovement(id: string): Promise<void> {
    return this.cashBoxAccess.deleteMovement(id);
  }

  async existsByReference(groupId: string, referenceId: string): Promise<boolean> {
    return this.cashBoxAccess.existsByReference(groupId, referenceId);
  }

  async deleteByReference(groupId: string, referenceId: string): Promise<void> {
    return this.cashBoxAccess.deleteByReference(groupId, referenceId);
  }

  async deleteByReferenceIds(groupId: string, referenceIds: string[]): Promise<void> {
    return this.cashBoxAccess.deleteByReferenceIds(groupId, referenceIds);
  }
}
