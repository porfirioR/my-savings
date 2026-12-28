import { Injectable } from '@nestjs/common';
import { BaseAccessService, DbContextService } from '.';
import { RuedaEntity, RuedaMonthlyPaymentEntity, RuedaSlotEntity } from '../entities';
import { CreateRuedaAccessRequest, CreateRuedaSlotAccessRequest, RuedaAccessModel, RuedaSlotAccessModel, UpdateRuedaAccessRequest } from '../../../access/contracts/ruedas';
import { SlotHandover } from '../../../utility/helpers';

interface CashBalanceSuggestion {
  suggestedLoanAmount: number;
  cajaBalance: number;
  projectedMonthlyIncome: number;
}

@Injectable()
export class RuedasAccess extends BaseAccessService {
  constructor(dbContextService: DbContextService) {
    super(dbContextService);
  }

  private mapSlotToModel(entity: RuedaSlotEntity & { members?: { first_name: string; last_name: string } }): RuedaSlotAccessModel {
    return {
      id: entity.id,
      ruedaId: entity.rueda_id,
      memberId: entity.member_id,
      memberName: entity.members
        ? `${entity.members.first_name} ${entity.members.last_name}`
        : undefined,
      position: entity.slot_position,
      loanAmount: entity.loan_amount,
      installmentAmount: entity.installment_amount,
      totalToReturn: entity.total_to_return,
      loanMonth: entity.loan_month,
      loanYear: entity.loan_year,
      status: entity.status,
      createdAt: entity.created_at,
      updatedAt: entity.updated_at,
      previousLoanAmount: entity.previous_loan_amount,
    };
  }

  private mapToModel(entity: RuedaEntity, slots?: RuedaSlotAccessModel[], slotCount?: number): RuedaAccessModel {
    return {
      id: entity.id,
      groupId: entity.group_id,
      ruedaNumber: entity.rueda_number,
      type: entity.type,
      loanAmount: entity.loan_amount,
      interestRate: entity.interest_rate,
      contributionAmount: entity.contribution_amount,
      installmentAmount: entity.installment_amount,
      totalToReturn: entity.total_to_return,
      roundingUnit: entity.rounding_unit,
      startMonth: entity.start_month,
      startYear: entity.start_year,
      endMonth: entity.end_month,
      endYear: entity.end_year,
      status: entity.status,
      historicalContributionTotal: entity.historical_contribution_total,
      previousRuedaId: entity.previous_rueda_id,
      slotAmountMode: entity.slot_amount_mode,
      notes: entity.notes,
      createdAt: entity.created_at,
      updatedAt: entity.updated_at,
      contributionLabel: entity.contribution_label,
      slots,
      slotCount: slotCount ?? slots?.length,
    };
  }

  async findByGroup(groupId: string): Promise<RuedaAccessModel[]> {
    const { data, error } = await this.dbContext
      .from('ruedas')
      .select('*, rueda_slots(count)')
      .eq('group_id', groupId)
      .order('rueda_number', { ascending: true });

    if (error) throw new Error(error.message);
    return (data as any[]).map((e) =>
      this.mapToModel(e as RuedaEntity, undefined, Number(e.rueda_slots?.[0]?.count ?? 0)),
    );
  }

  async findById(id: string): Promise<RuedaAccessModel> {
    const { data: ruedaData, error: ruedaError } = await this.dbContext
      .from('ruedas')
      .select('*')
      .eq('id', id)
      .single();

    if (ruedaError) throw new Error(ruedaError.message);

    const { data: slotsData, error: slotsError } = await this.dbContext
      .from('rueda_slots')
      .select('*, members(first_name, last_name)')
      .eq('rueda_id', id)
      .order('slot_position', { ascending: true });

    if (slotsError) throw new Error(slotsError.message);

    const slots = (slotsData as any[]).map((s) => this.mapSlotToModel(s));
    return this.mapToModel(ruedaData as RuedaEntity, slots);
  }

  async findActive(groupId: string): Promise<RuedaAccessModel | null> {
    const { data: ruedaData, error: ruedaError } = await this.dbContext
      .from('ruedas')
      .select('*')
      .eq('group_id', groupId)
      .eq('status', 'active')
      .maybeSingle();

    if (ruedaError) throw new Error(ruedaError.message);
    if (!ruedaData) return null;

    const { data: slotsData, error: slotsError } = await this.dbContext
      .from('rueda_slots')
      .select('*, members(first_name, last_name)')
      .eq('rueda_id', (ruedaData as RuedaEntity).id)
      .order('slot_position', { ascending: true });

    if (slotsError) throw new Error(slotsError.message);

    const slots = (slotsData as any[]).map((s) => this.mapSlotToModel(s));
    return this.mapToModel(ruedaData as RuedaEntity, slots);
  }

  async create(req: CreateRuedaAccessRequest): Promise<RuedaAccessModel> {
    const { data, error } = await this.dbContext
      .from('ruedas')
      .insert({
        group_id: req.groupId,
        rueda_number: req.ruedaNumber,
        type: req.type,
        loan_amount: req.loanAmount,
        interest_rate: req.interestRate,
        contribution_amount: req.contributionAmount,
        installment_amount: req.installmentAmount,
        total_to_return: req.totalToReturn,
        rounding_unit: req.roundingUnit,
        start_month: req.startMonth,
        start_year: req.startYear,
        end_month: null,
        end_year: null,
        status: req.status,
        historical_contribution_total: req.historicalContributionTotal ?? null,
        previous_rueda_id: req.previousRuedaId ?? null,
        slot_amount_mode: req.slotAmountMode,
        notes: req.notes ?? null,
      })
      .select()
      .single();

    this.throwIfError(error);
    return this.mapToModel(data as RuedaEntity);
  }

  async update(id: string, req: UpdateRuedaAccessRequest): Promise<RuedaAccessModel> {
    const updatePayload: Partial<RuedaEntity> = {};
    if (req.type !== undefined) updatePayload.type = req.type;
    if (req.loanAmount !== undefined) updatePayload.loan_amount = req.loanAmount;
    if (req.interestRate !== undefined) updatePayload.interest_rate = req.interestRate;
    if (req.contributionAmount !== undefined) updatePayload.contribution_amount = req.contributionAmount;
    if (req.installmentAmount !== undefined) updatePayload.installment_amount = req.installmentAmount;
    if (req.totalToReturn !== undefined) updatePayload.total_to_return = req.totalToReturn;
    if (req.roundingUnit !== undefined) updatePayload.rounding_unit = req.roundingUnit;
    if (req.startMonth !== undefined) updatePayload.start_month = req.startMonth;
    if (req.startYear !== undefined) updatePayload.start_year = req.startYear;
    if (req.endMonth !== undefined) updatePayload.end_month = req.endMonth;
    if (req.endYear !== undefined) updatePayload.end_year = req.endYear;
    if (req.status !== undefined) updatePayload.status = req.status;
    if (req.historicalContributionTotal !== undefined) updatePayload.historical_contribution_total = req.historicalContributionTotal;
    if (req.previousRuedaId !== undefined) updatePayload.previous_rueda_id = req.previousRuedaId;
    if (req.slotAmountMode !== undefined) updatePayload.slot_amount_mode = req.slotAmountMode;
    if (req.notes !== undefined) updatePayload.notes = req.notes;

    const { data, error } = await this.dbContext
      .from('ruedas')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    this.throwIfError(error);
    return this.mapToModel(data as RuedaEntity);
  }

  async hasOtherActive(groupId: string, excludeId: string): Promise<boolean> {
    const { count, error } = await this.dbContext
      .from('ruedas')
      .select('id', { count: 'exact', head: true })
      .eq('group_id', groupId)
      .eq('status', 'active')
      .neq('id', excludeId);

    if (error) throw new Error(error.message);
    return (count ?? 0) > 0;
  }

  async upsertSlots(ruedaId: string, slots: CreateRuedaSlotAccessRequest[]): Promise<RuedaSlotAccessModel[]> {
    const records = slots.map((s) => ({
      rueda_id: ruedaId,
      member_id: s.memberId,
      slot_position: s.position,
      loan_amount: s.loanAmount,
      installment_amount: s.installmentAmount,
      total_to_return: s.totalToReturn,
      loan_month: s.loanMonth,
      loan_year: s.loanYear,
      status: s.status,
      previous_loan_amount: s.previousLoanAmount ?? null,
    }));

    const { data, error } = await this.dbContext
      .from('rueda_slots')
      .upsert(records, { onConflict: 'rueda_id,slot_position' })
      .select();

    this.throwIfError(error);
    return (data as RuedaSlotEntity[]).map((e) => this.mapSlotToModel(e));
  }

  async calculateSuggestion(groupId: string): Promise<CashBalanceSuggestion> {
    const { data: balanceData, error: balanceError } = await this.dbContext
      .from('v_cash_balance')
      .select('*')
      .eq('group_id', groupId)
      .maybeSingle();

    if (balanceError) throw new Error(balanceError.message);

    const cajaBalance = (balanceData as any)?.balance ?? 0;

    const { data: ruedaData, error: ruedaError } = await this.dbContext
      .from('ruedas')
      .select('contribution_amount, installment_amount')
      .eq('group_id', groupId)
      .eq('status', 'active')
      .maybeSingle();

    if (ruedaError) throw new Error(ruedaError.message);

    const contributionAmount = (ruedaData as any)?.contribution_amount ?? 0;
    const installmentAmount = (ruedaData as any)?.installment_amount ?? 0;
    const projectedMonthlyIncome = contributionAmount * 15 + installmentAmount * 14;

    const suggestedLoanAmount = cajaBalance + projectedMonthlyIncome;

    return {
      suggestedLoanAmount,
      cajaBalance,
      projectedMonthlyIncome,
    };
  }

  async findMonthlyPaymentsByRueda(ruedaId: string): Promise<RuedaMonthlyPaymentEntity[]> {
    const { data, error } = await this.dbContext
      .from('rueda_monthly_payments')
      .select('*')
      .eq('rueda_id', ruedaId);
    if (error) throw new Error(error.message);
    return (data ?? []) as RuedaMonthlyPaymentEntity[];
  }


  async updateSlotsPreviousLoanAmount(ruedaId: string, slots: { position: number; previousLoanAmount?: number | null; memberId?: string }[]): Promise<void> {
    for (const slot of slots) {
      const update: { previous_loan_amount: number | null; member_id?: string } = {
        previous_loan_amount: slot.previousLoanAmount ?? null,
      };
      if (slot.memberId) update.member_id = slot.memberId;

      const { error } = await this.dbContext
        .from('rueda_slots')
        .update(update)
        .eq('rueda_id', ruedaId)
        .eq('slot_position', slot.position);
      this.throwIfError(error);
    }
  }

  async updateSlotsDates(ruedaId: string, startMonth: number, startYear: number): Promise<void> {
    const { data, error } = await this.dbContext
      .from('rueda_slots')
      .select('slot_position')
      .eq('rueda_id', ruedaId)
      .order('slot_position', { ascending: true });

    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return;

    for (const row of data as { slot_position: number }[]) {
      const offset = startMonth - 1 + (row.slot_position - 1);
      const loanMonth = (offset % 12) + 1;
      const loanYear = startYear + Math.floor(offset / 12);

      const { error: updateError } = await this.dbContext
        .from('rueda_slots')
        .update({ loan_month: loanMonth, loan_year: loanYear })
        .eq('rueda_id', ruedaId)
        .eq('slot_position', row.slot_position);

      if (updateError) throw new Error(updateError.message);
    }
  }

  async hasUnpaidPayments(ruedaId: string): Promise<boolean> {
    const { count, error } = await this.dbContext
      .from('rueda_monthly_payments')
      .select('id', { count: 'exact', head: true })
      .eq('rueda_id', ruedaId)
      .eq('is_paid', false);

    if (error) throw new Error(error.message);
    return (count ?? 0) > 0;
  }

  async delete(id: string): Promise<void> {
    const { error } = await this.dbContext.from('ruedas').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async findActiveSlotByMember(groupId: string, memberId: string): Promise<{
    ruedaId: string;
    ruedaNumber: number;
    slotPosition: number;
    loanMonth: number;
    loanYear: number;
  } | null> {
    const { data, error } = await this.dbContext
      .from('rueda_slots')
      .select('slot_position, loan_month, loan_year, ruedas!inner(id, rueda_number, group_id, status)')
      .eq('member_id', memberId)
      .eq('ruedas.group_id', groupId)
      .eq('ruedas.status', 'active')
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;

    const row = data as any;
    return {
      ruedaId: row.ruedas.id,
      ruedaNumber: row.ruedas.rueda_number,
      slotPosition: row.slot_position,
      loanMonth: row.loan_month,
      loanYear: row.loan_year,
    };
  }

  /** Members who left a slot of this rueda through a replacement, oldest first. */
  async findSlotHandovers(ruedaId: string): Promise<SlotHandover[]> {
    const { data, error } = await this.dbContext
      .from('member_replacements')
      .select('slot_position, outgoing_member_id, members!outgoing_member_id(first_name, last_name, left_month, left_year)')
      .eq('rueda_id', ruedaId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(error.message);
    return (data as any[])
      .filter((r) => r.members?.left_month && r.members?.left_year)
      .map((r) => ({
        slotPosition: r.slot_position,
        memberId: r.outgoing_member_id,
        memberName: `${r.members.first_name} ${r.members.last_name}`,
        leftMonth: r.members.left_month,
        leftYear: r.members.left_year,
      }));
  }

  async reassignSlotMember(ruedaId: string, slotPosition: number, memberId: string): Promise<void> {
    const { error } = await this.dbContext
      .from('rueda_slots')
      .update({ member_id: memberId })
      .eq('rueda_id', ruedaId)
      .eq('slot_position', slotPosition);

    if (error) throw new Error(error.message);
  }

  async updateContributionLabel(id: string, label: string): Promise<void> {
    const { error } = await this.dbContext
      .from('ruedas')
      .update({ contribution_label: label.trim() || null })
      .eq('id', id);
    if (error) throw new Error(error.message);
  }
}
