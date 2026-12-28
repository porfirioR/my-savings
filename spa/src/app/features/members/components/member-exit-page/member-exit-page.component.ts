import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge, Subscription } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { MembersService } from '../../services/members.service';
import { MemberReplacementsService } from '../../../member-replacements/services/member-replacements.service';
import { ContributionsService } from '../../../contributions/services/contributions.service';
import { AccumulatedContributionBreakdownItem } from '../../../contributions/models/contribution.model';
import { RuedasService } from '../../../ruedas/services/ruedas.service';
import { RemainingLoanBalance } from '../../../ruedas/models/rueda.model';
import { ExitMemberFormGroup, ReplacementFormGroup } from '../../../../core/forms';
import { ToastService } from '../../../../core/services/toast.service';
import { backendErrorToastKey } from '../../../../core/services/backend-error.util';
import { ThousandsInputDirective } from '../../../../core/directives/thousands-input.directive';
import { LocaleNumberPipe } from '../../../../core/pipes/locale-number.pipe';

interface BuyInRow {
  installmentNumber: number;
  month: number;
  year: number;
  amount: number;
}

@Component({
  selector: 'app-member-exit-page',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, TranslateModule, LocaleNumberPipe, RouterLink, ThousandsInputDirective],
  template: `
    <div>
      <a [routerLink]="['..', '..']" class="inline-flex items-center gap-1.5 text-sm text-base-content/60 hover:text-base-content transition-colors mb-3">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/>
        </svg>
        {{ 'NAV.MEMBERS' | translate }}
      </a>
      <h2 class="text-2xl font-bold tracking-tight mb-1">{{ 'MEMBERS.EXIT' | translate }} &mdash; {{ memberName() }}</h2>
      <p class="text-sm text-base-content/50 mb-6">{{ 'MEMBERS.EXIT_SUBTITLE' | translate }}</p>

      <div class="card bg-base-200 border border-base-300 p-4 mb-5">
          <form [formGroup]="form">
            <p class="text-xs font-semibold uppercase text-base-content/40 mb-2">{{ 'MEMBERS.CONTRIBUTIONS_SECTION' | translate }}</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <fieldset class="fieldset">
                <legend class="fieldset-legend">{{ 'MEMBERS.LEFT' | translate }} {{ 'PAYMENTS.MONTH' | translate }} <span class="text-error">*</span></legend>
                <select class="select select-bordered w-full" formControlName="leftMonth">
                  @for (m of months; track m) {
                    <option [ngValue]="m">{{ 'MONTHS.' + m | translate }}</option>
                  }
                </select>
              </fieldset>
              <fieldset class="fieldset">
                <legend class="fieldset-legend">{{ 'PAYMENTS.YEAR' | translate }} <span class="text-error">*</span></legend>
                <div class="flex gap-2">
                  <input type="number" class="input input-bordered w-full" formControlName="leftYear"
                    [class.input-error]="form.controls.leftYear.invalid && form.controls.leftYear.touched" />
                  <button type="button" class="btn btn-outline whitespace-nowrap" [disabled]="searchingContributions()" (click)="searchAccumulated()">
                    @if (searchingContributions()) { <span class="loading loading-spinner loading-xs"></span> }
                    {{ 'MEMBERS.SEARCH_CONTRIBUTIONS' | translate }}
                  </button>
                </div>
                @if (form.controls.leftYear.invalid && form.controls.leftYear.touched) {
                  <span class="text-error text-xs mt-1">{{ 'VALIDATION.YEAR_INVALID' | translate }}</span>
                }
              </fieldset>
            </div>

            @if (breakdown()) {
              <div class="flex justify-center mb-3">
                <button type="button" class="btn btn-ghost btn-xs gap-1" (click)="showBreakdown.set(!showBreakdown())">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                  </svg>
                  {{ (showBreakdown() ? 'MEMBERS.HIDE_DETAILS' : 'MEMBERS.SHOW_DETAILS') | translate }}
                </button>
              </div>
            }

            @if (breakdown() && showBreakdown()) {
              <div class="mb-4 overflow-x-auto">
                <table class="table table-xs w-full">
                  <tbody>
                    @for (item of breakdown(); track item.columnId) {
                      <tr>
                        <td>
                          {{ item.label }}
                          @if (item.months && item.monthlyAmount) {
                            <span class="text-base-content/60">
                              ({{ 'MEMBERS.CONTRIBUTION_MONTHS' | translate:{ amount: (item.monthlyAmount | localeNumber), count: item.months } }})
                            </span>
                          }
                          @if (item.pendingMonths.length > 0) {
                            <div class="text-base-content/60">
                              {{ 'MEMBERS.CONTRIBUTION_PENDING' | translate:{ count: item.pendingMonths.length } }}
                              @for (p of item.pendingMonths; track $index) {{{ 'MONTHS.' + p.month | translate }} {{ p.year }}{{ $last ? '' : ', ' }}}
                            </div>
                          }
                        </td>
                        <td class="text-right font-mono align-top">{{ item.amount | localeNumber }} Gs</td>
                      </tr>
                    }
                    <tr class="font-semibold border-t border-base-300">
                      <td>{{ 'APP.TOTAL' | translate }}</td>
                      <td class="text-right font-mono">{{ breakdownTotal() | localeNumber }} Gs</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            }

            <fieldset class="fieldset sm:w-1/2">
              <legend class="fieldset-legend">{{ 'MEMBERS.ACCUMULATED_CONTRIBUTIONS' | translate }} <span class="text-error">*</span></legend>
              <input type="text" inputmode="numeric" appThousandsInput class="input input-bordered w-full" formControlName="accumulatedContributions"
                [class.input-error]="form.controls.accumulatedContributions.invalid && form.controls.accumulatedContributions.touched" />
              @if (form.controls.accumulatedContributions.invalid && form.controls.accumulatedContributions.touched) {
                <span class="text-error text-xs mt-1">{{ 'VALIDATION.REQUIRED' | translate }}</span>
              }
            </fieldset>

            <div class="divider my-4"></div>

            <p class="text-xs font-semibold uppercase text-base-content/40 mb-2">{{ 'MEMBERS.LOAN_SECTION' | translate }}</p>
            <fieldset class="fieldset sm:w-1/2">
              <legend class="fieldset-legend">{{ 'MEMBERS.REMAINING_LOAN_BALANCE' | translate }} <span class="text-error">*</span></legend>
              <div class="flex gap-2">
                <input type="text" inputmode="numeric" appThousandsInput class="input input-bordered w-full" formControlName="remainingLoanBalance"
                  [class.input-error]="form.controls.remainingLoanBalance.invalid && form.controls.remainingLoanBalance.touched" />
                <button type="button" class="btn btn-outline whitespace-nowrap" [disabled]="searchingLoanBalance()" (click)="searchRemainingLoanBalance()">
                  @if (searchingLoanBalance()) { <span class="loading loading-spinner loading-xs"></span> }
                  {{ 'MEMBERS.SEARCH_LOAN_BALANCE' | translate }}
                </button>
              </div>
              @if (form.controls.remainingLoanBalance.invalid && form.controls.remainingLoanBalance.touched) {
                <span class="text-error text-xs mt-1">{{ 'VALIDATION.REQUIRED' | translate }}</span>
              }
            </fieldset>

            @if (loanBalanceDetail()?.totalInstallments) {
              <div class="flex justify-center mt-3">
                <button type="button" class="btn btn-ghost btn-xs gap-1" (click)="showLoanDetail.set(!showLoanDetail())">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                  </svg>
                  {{ (showLoanDetail() ? 'MEMBERS.HIDE_DETAILS' : 'MEMBERS.SHOW_DETAILS') | translate }}
                </button>
              </div>
            }

            @if (loanBalanceDetail(); as detail) {
              @if (detail.totalInstallments === 0) {
                <p class="text-xs text-base-content/60 mt-2">{{ 'MEMBERS.LOAN_NONE' | translate }}</p>
              } @else if (showLoanDetail()) {
                <div class="mt-3 overflow-x-auto">
                  <table class="table table-xs w-full">
                    <tbody>
                      @for (row of detail.installments; track row.installmentNumber) {
                        <tr [class.text-base-content/60]="row.status !== 'paid'" [class.bg-base-300/50]="row.status === 'pending'">
                          <td>
                            {{ 'MONTHS.' + row.month | translate }} {{ row.year }} &mdash; {{ 'MEMBERS.LOAN_INSTALLMENT_LABEL' | translate }} {{ row.installmentNumber }}/{{ detail.totalInstallments }}
                            @if (row.status === 'pending') {
                              <span class="badge badge-xs badge-neutral ml-2">{{ 'MEMBERS.LOAN_STATUS_PENDING' | translate }}</span>
                            } @else if (row.status === 'remaining') {
                              <span class="badge badge-xs badge-warning ml-2">{{ 'MEMBERS.LOAN_STATUS_REMAINING' | translate }}</span>
                            }
                          </td>
                          <td class="text-right font-mono">{{ row.amount | localeNumber }} Gs</td>
                        </tr>
                      }
                      <tr class="font-semibold border-t border-base-300">
                        <td>{{ 'MEMBERS.LOAN_TOTAL_AT_EXIT' | translate }}</td>
                        <td class="text-right font-mono">{{ ((detail.paidInstallments + detail.pendingInstallments) * detail.installmentAmount) | localeNumber }} Gs</td>
                      </tr>
                    </tbody>
                  </table>
                  <p class="text-xs text-base-content/60 mt-3 text-right font-mono">
                    {{ 'MEMBERS.LOAN_REMAINING_CALC' | translate:{
                      total: detail.totalInstallments,
                      paid: detail.paidInstallments,
                      pending: detail.pendingInstallments,
                      remaining: detail.remainingInstallments,
                      amount: (detail.installmentAmount | localeNumber),
                      result: (detail.remainingBalance | localeNumber)
                    } }}
                  </p>
                </div>
              }
            }
          </form>
        </div>

        <div class="card bg-base-200 border border-base-300 p-4 mb-5">
          <label class="label cursor-pointer justify-start gap-3 mb-2">
            <input type="checkbox" class="checkbox checkbox-sm checkbox-primary" [(ngModel)]="replaceEnabled" [ngModelOptions]="{ standalone: true }" (ngModelChange)="onReplaceToggle($event)" />
            <span class="label-text font-medium">{{ 'MEMBERS.REPLACE_TOGGLE' | translate }}</span>
          </label>

          @if (replaceEnabled) {
            <p class="text-xs text-base-content/50 mb-3">{{ 'MEMBERS.REPLACE_HINT' | translate }}</p>
            <form [formGroup]="replacementForm">
              @if (hasInstallmentsAfterExit()) {
              <p class="text-xs font-semibold uppercase text-base-content/40 mb-2">{{ 'MEMBERS.OUTGOING_SECTION' | translate }}</p>
              <fieldset class="fieldset mb-4 sm:w-1/2">
                <legend class="fieldset-legend">{{ 'MEMBERS.OUTGOING_MONTHLY_AMOUNT' | translate }}</legend>
                <div class="relative">
                  <div class="input input-bordered w-full flex items-center bg-base-200 text-base-content/70">
                    {{ replacementForm.controls.outgoingMonthlyAmount.value | localeNumber }}
                  </div>
                  @if (outgoingAmountLoading()) {
                    <span class="loading loading-spinner loading-xs absolute right-3 top-1/2 -translate-y-1/2"></span>
                  }
                </div>
                <p class="text-xs text-base-content/40 mt-1">{{ 'MEMBERS.OUTGOING_MONTHLY_AMOUNT_HINT' | translate }}</p>
              </fieldset>
              }

              <p class="text-xs font-semibold uppercase text-base-content/40 mb-2">{{ 'MEMBERS.INCOMING_SECTION' | translate }}</p>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                <fieldset class="fieldset">
                  <legend class="fieldset-legend">{{ 'MEMBERS.FIRST_NAME' | translate }} <span class="text-error">*</span></legend>
                  <input type="text" class="input input-bordered w-full" formControlName="incomingFirstName"
                    [class.input-error]="replacementForm.controls.incomingFirstName.invalid && replacementForm.controls.incomingFirstName.touched" />
                </fieldset>
                <fieldset class="fieldset">
                  <legend class="fieldset-legend">{{ 'MEMBERS.LAST_NAME' | translate }} <span class="text-error">*</span></legend>
                  <input type="text" class="input input-bordered w-full" formControlName="incomingLastName"
                    [class.input-error]="replacementForm.controls.incomingLastName.invalid && replacementForm.controls.incomingLastName.touched" />
                </fieldset>
                <fieldset class="fieldset">
                  <legend class="fieldset-legend">{{ 'MEMBERS.PHONE' | translate }}</legend>
                  <input type="text" class="input input-bordered w-full" formControlName="incomingPhone" />
                </fieldset>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-1">
                <fieldset class="fieldset">
                  <legend class="fieldset-legend">{{ 'MEMBERS.INCOMING_TOTAL_AMOUNT' | translate }} <span class="text-error">*</span></legend>
                  <input type="text" inputmode="numeric" appThousandsInput class="input input-bordered w-full" formControlName="incomingTotalAmount"
                    [class.input-error]="replacementForm.controls.incomingTotalAmount.invalid && replacementForm.controls.incomingTotalAmount.touched" />
                </fieldset>
                <fieldset class="fieldset">
                  <legend class="fieldset-legend">{{ 'MEMBERS.INCOMING_INSTALLMENTS' | translate }} <span class="text-error">*</span></legend>
                  <input type="number" min="1" [attr.max]="maxInstallments()" class="input input-bordered w-full" formControlName="incomingInstallments"
                    [class.input-error]="replacementForm.controls.incomingInstallments.invalid || tooManyInstallments()" />
                  @if (tooManyInstallments()) {
                    <span class="text-error text-xs mt-1">{{ 'MEMBERS.INCOMING_INSTALLMENTS_MAX' | translate:{ max: maxInstallments() } }} {{ 'MONTHS.' + monthOf(firstAllowedPeriod()) | translate }} {{ yearOf(firstAllowedPeriod()) }}.</span>
                  }
                </fieldset>
                <fieldset class="fieldset">
                  <legend class="fieldset-legend">{{ 'MEMBERS.INCOMING_LAST_INSTALLMENT' | translate }}</legend>
                  <select class="select select-bordered w-full" formControlName="incomingEndPeriod">
                    @for (period of endPeriodOptions(); track period) {
                      <option [ngValue]="period">
                        {{ 'MONTHS.' + monthOf(period) | translate }} {{ yearOf(period) }}{{ period === exitPeriod() ? ' (' + ('MEMBERS.EXIT_MONTH' | translate) + ')' : '' }}
                      </option>
                    }
                  </select>
                </fieldset>
              </div>
              <p class="text-xs text-base-content/60">
                {{ 'MEMBERS.INCOMING_TOTAL_CALC' | translate:{
                  contributions: (form.controls.accumulatedContributions.value | localeNumber),
                  loan: (form.controls.remainingLoanBalance.value | localeNumber),
                  result: (suggestedIncomingTotal() | localeNumber)
                } }}
                @if (replacementForm.controls.incomingTotalAmount.value !== suggestedIncomingTotal()) {
                  <button type="button" class="btn btn-ghost btn-xs" (click)="useSuggestedTotal()">{{ 'MEMBERS.INCOMING_USE_SUGGESTED' | translate }}</button>
                }
              </p>

              @if (buyInRows().length > 0) {
                <div class="mt-4 overflow-x-auto">
                  <table class="table table-sm w-full">
                    <thead>
                      <tr class="text-base-content/60">
                        <th>{{ 'MEMBERS.LOAN_INSTALLMENT_LABEL' | translate }}</th>
                        <th>{{ 'PAYMENTS.MONTH' | translate }}</th>
                        <th class="text-right">{{ 'MEMBERS.INCOMING_PAYS' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of buyInRows(); track row.installmentNumber) {
                        <tr>
                          <td>{{ row.installmentNumber }}/{{ buyInRows().length }}</td>
                          <td>{{ 'MONTHS.' + row.month | translate }} {{ row.year }}</td>
                          <td class="text-right font-mono">{{ row.amount | localeNumber }} Gs</td>
                        </tr>
                      }
                      <tr class="font-semibold border-t border-base-300">
                        <td colspan="2">{{ 'APP.TOTAL' | translate }}</td>
                        <td class="text-right font-mono">{{ replacementForm.controls.incomingTotalAmount.value | localeNumber }} Gs</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              }
            </form>
          }
        </div>

      @if (form.valid) {
        <p class="text-sm mb-5">
          @if (settlement() > 0) {
            {{ 'MEMBERS.SETTLEMENT_RECEIVES' | translate:{ amount: (settlement() | localeNumber) } }}
          } @else if (settlement() < 0) {
            {{ 'MEMBERS.SETTLEMENT_PAYS' | translate:{ amount: (-settlement() | localeNumber) } }}
          } @else {
            {{ 'MEMBERS.SETTLEMENT_ZERO' | translate }}
          }
        </p>
      }

      @if (errorMsg()) {
        <div class="alert alert-error mb-5">
          <span>{{ errorMsg()! | translate }}</span>
        </div>
      }

      <div class="flex justify-end gap-2">
        <a [routerLink]="['..', '..']" class="btn btn-ghost">{{ 'APP.CANCEL' | translate }}</a>
        <button class="btn btn-primary" [disabled]="!canConfirm()" (click)="processExit()">
          @if (saving()) { <span class="loading loading-spinner loading-xs"></span> }
          {{ 'APP.CONFIRM' | translate }}
        </button>
      </div>
    </div>
  `,
})
export class MemberExitPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(MembersService);
  private readonly replacementsService = inject(MemberReplacementsService);
  private readonly contributionsService = inject(ContributionsService);
  private readonly ruedasService = inject(RuedasService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly currentPeriod = new Date().getFullYear() * 12 + new Date().getMonth();
  private contributionsRequest?: Subscription;
  private loanRequest?: Subscription;

  groupId = '';
  memberId = '';

  saving = signal(false);
  errorMsg = signal<string | null>(null);
  outgoingAmountLoading = signal(false);
  searchingContributions = signal(false);
  breakdown = signal<AccumulatedContributionBreakdownItem[] | null>(null);
  showBreakdown = signal(true);
  searchingLoanBalance = signal(false);
  loanBalanceDetail = signal<RemainingLoanBalance | null>(null);
  showLoanDetail = signal(true);
  replaceEnabled = true;
  months = Array.from({ length: 12 }, (_, i) => i + 1);

  form: FormGroup<ExitMemberFormGroup> = this.fb.nonNullable.group({
    leftMonth: [new Date().getMonth() + 1, Validators.required],
    leftYear: [new Date().getFullYear(), [Validators.required, Validators.min(2000)]],
    accumulatedContributions: [0, [Validators.required, Validators.min(0)]],
    remainingLoanBalance: [0, [Validators.required, Validators.min(0)]],
  });

  replacementForm: FormGroup<ReplacementFormGroup> = this.fb.nonNullable.group({
    incomingFirstName: ['', Validators.required],
    incomingLastName: ['', Validators.required],
    incomingPhone: [''],
    outgoingMonthlyAmount: [{ value: 0, disabled: true }],
    incomingTotalAmount: [0, [Validators.required, Validators.min(0)]],
    incomingInstallments: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
    incomingEndPeriod: [new Date().getFullYear() * 12 + new Date().getMonth(), Validators.required],
  });

  memberName(): string {
    const m = this.service.members().find((m) => m.id === this.memberId);
    return m ? `${m.firstName} ${m.lastName}` : '';
  }

  monthOf(period: number): number {
    return (period % 12) + 1;
  }

  yearOf(period: number): number {
    return Math.floor(period / 12);
  }

  exitPeriod(): number {
    const { leftMonth, leftYear } = this.form.getRawValue();
    return leftYear * 12 + leftMonth - 1;
  }

  /**
   * Registered ahead of time, the buy-in can start this month at the earliest.
   * Registered once the exit month arrived, earlier months are allowed too, to
   * record what the incoming member already paid in parallel.
   */
  firstAllowedPeriod(): number {
    const exit = this.exitPeriod();
    return exit > this.currentPeriod ? this.currentPeriod : exit - 11;
  }

  /** From the first allowed month up to a year after the exit, for buy-ins that go on afterwards. */
  endPeriodOptions(): number[] {
    if (this.form.controls.leftYear.invalid) return [];
    const first = Math.min(this.currentPeriod, this.exitPeriod());
    return Array.from({ length: this.exitPeriod() + 12 - first + 1 }, (_, i) => first + i);
  }

  maxInstallments(): number {
    return this.replacementForm.controls.incomingEndPeriod.value - this.firstAllowedPeriod() + 1;
  }

  tooManyInstallments(): boolean {
    return this.replacementForm.controls.incomingInstallments.value > this.maxInstallments();
  }

  hasInstallmentsAfterExit(): boolean {
    return this.replacementForm.controls.incomingEndPeriod.value > this.exitPeriod();
  }

  /** Positive: the member receives it from the caja. Negative: the member owes it. */
  settlement(): number {
    const { accumulatedContributions, remainingLoanBalance } = this.form.getRawValue();
    return (accumulatedContributions ?? 0) - (remainingLoanBalance ?? 0);
  }

  /** The incoming member covers what the outgoing member is given back. */
  suggestedIncomingTotal(): number {
    return Math.max(0, this.settlement());
  }

  useSuggestedTotal(): void {
    const control = this.replacementForm.controls.incomingTotalAmount;
    control.setValue(this.suggestedIncomingTotal());
    control.markAsPristine();
  }

  /** Same split the backend saves: equal parts, with the rounding difference on the last one. */
  buyInRows(): BuyInRow[] {
    const { incomingTotalAmount: total, incomingInstallments: count, incomingEndPeriod: end } = this.replacementForm.getRawValue();
    if (!total || this.replacementForm.controls.incomingInstallments.invalid || this.tooManyInstallments()) return [];
    const base = Math.floor(total / count);
    return Array.from({ length: count }, (_, i) => {
      const period = end - count + 1 + i;
      return {
        installmentNumber: i + 1,
        month: this.monthOf(period),
        year: this.yearOf(period),
        amount: i === count - 1 ? total - base * (count - 1) : base,
      };
    });
  }

  canConfirm(): boolean {
    if (this.form.invalid || this.saving() || this.searchingContributions() || this.searchingLoanBalance()) return false;
    return !this.replaceEnabled || (this.replacementForm.valid && !this.tooManyInstallments());
  }

  breakdownTotal(): number {
    return (this.breakdown() ?? []).reduce((sum, item) => sum + item.amount, 0);
  }

  ngOnInit(): void {
    this.groupId = this.route.snapshot.parent?.paramMap.get('groupId') ?? '';
    this.memberId = this.route.snapshot.paramMap.get('memberId') ?? '';
    if (this.service.members().length === 0) {
      this.service.loadByGroup(this.groupId);
    }
    this.onReplaceToggle(this.replaceEnabled);

    const { leftMonth, leftYear, accumulatedContributions, remainingLoanBalance } = this.form.controls;
    // The suggested total follows the two amounts above until it is edited by hand
    merge(accumulatedContributions.valueChanges, remainingLoanBalance.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.replacementForm.controls.incomingTotalAmount.pristine) this.useSuggestedTotal();
      });
    merge(leftMonth.valueChanges, leftYear.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.recalculate());
    this.recalculate();
  }

  /** Everything depends on the exit month, so it is recalculated whenever that changes. */
  private recalculate(): void {
    if (this.form.controls.leftMonth.invalid || this.form.controls.leftYear.invalid) return;
    this.replacementForm.controls.incomingEndPeriod.setValue(this.exitPeriod());
    this.searchAccumulated();
    this.searchRemainingLoanBalance();
  }

  searchAccumulated(): void {
    if (this.form.controls.leftMonth.invalid || this.form.controls.leftYear.invalid) return;
    const { leftMonth, leftYear } = this.form.getRawValue();
    this.searchingContributions.set(true);
    this.contributionsRequest?.unsubscribe();
    this.contributionsRequest = this.contributionsService.getAccumulated(this.groupId, this.memberId, leftMonth, leftYear).subscribe({
      next: (result) => {
        this.searchingContributions.set(false);
        this.form.controls.accumulatedContributions.setValue(result.total);
        this.breakdown.set(result.breakdown);
      },
      error: (err) => {
        this.searchingContributions.set(false);
        this.errorMsg.set(backendErrorToastKey(err, 'MEMBERS.SEARCH_CONTRIBUTIONS_ERROR'));
      },
    });
  }

  searchRemainingLoanBalance(): void {
    if (this.form.controls.leftMonth.invalid || this.form.controls.leftYear.invalid) return;
    const { leftMonth, leftYear } = this.form.getRawValue();
    this.searchingLoanBalance.set(true);
    this.loanRequest?.unsubscribe();
    this.loanRequest = this.ruedasService.getRemainingLoanBalance(this.groupId, this.memberId, leftMonth, leftYear).subscribe({
      next: (result) => {
        this.searchingLoanBalance.set(false);
        this.form.controls.remainingLoanBalance.setValue(result.remainingBalance);
        this.loanBalanceDetail.set(result);
      },
      error: (err) => {
        this.searchingLoanBalance.set(false);
        this.errorMsg.set(backendErrorToastKey(err, 'MEMBERS.SEARCH_LOAN_BALANCE_ERROR'));
      },
    });
  }

  onReplaceToggle(enabled: boolean): void {
    if (!enabled) return;
    this.outgoingAmountLoading.set(true);
    this.replacementsService.previewOutgoingAmount(this.groupId, this.memberId).subscribe({
      next: ({ outgoingMonthlyAmount }) => {
        this.outgoingAmountLoading.set(false);
        this.replacementForm.controls.outgoingMonthlyAmount.setValue(outgoingMonthlyAmount);
      },
      error: (err) => {
        this.outgoingAmountLoading.set(false);
        this.errorMsg.set(this.resolveErrorKey(err));
      },
    });
  }

  processExit(): void {
    if (!this.canConfirm()) return;
    this.errorMsg.set(null);
    this.saving.set(true);

    if (this.replaceEnabled) {
      const exit = this.form.getRawValue();
      const { incomingEndPeriod, ...replacement } = this.replacementForm.getRawValue();
      this.replacementsService.create(this.groupId, { outgoingMemberId: this.memberId, ...exit, ...replacement,
        incomingEndMonth: this.monthOf(incomingEndPeriod),
        incomingEndYear: this.yearOf(incomingEndPeriod),
      }).subscribe({
        next: () => {
          this.saving.set(false);
          this.toast.success('TOAST.MEMBER_REPLACEMENT_CREATED');
          this.goBack();
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMsg.set(this.resolveErrorKey(err));
        },
      });
    } else {
      this.service.exit(this.groupId, this.memberId, this.form.getRawValue()).subscribe({
        next: () => {
          this.saving.set(false);
          this.toast.success('TOAST.MEMBER_EXITED');
          this.goBack();
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMsg.set(this.resolveErrorKey(err));
        },
      });
    }
  }

  private resolveErrorKey(err: any): string {
    const msg = err?.error?.message;
    if (msg === 'ACTIVE_PARALLEL_LOANS') return 'MEMBERS.EXIT_ACTIVE_LOANS_ERROR';
    if (msg === 'NO_ACTIVE_SLOT') return 'MEMBERS.REPLACE_NO_ACTIVE_SLOT_ERROR';
    return 'MEMBERS.EXIT_ERROR';
  }

  private goBack(): void {
    this.router.navigate(['/groups', this.groupId, 'members']);
  }
}
