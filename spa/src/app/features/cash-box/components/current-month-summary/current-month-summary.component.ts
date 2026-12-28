import { Component, computed, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { CashCurrentMonth } from '../../models/cash-box.model';

@Component({
  selector: 'app-current-month-summary',
  standalone: true,
  imports: [DatePipe, DecimalPipe, TranslateModule],
  template: `
    @let s = summary();
    <div class="card bg-base-200 border border-base-300 mb-6">
      <div class="p-5">
        <div class="flex flex-wrap items-center gap-2 mb-5">
          <h3 class="font-semibold text-base">
            {{ ruedaName() }} &mdash; {{ 'MONTHS.' + s.month | translate }} {{ s.year }}
          </h3>
          <span class="badge badge-sm"
            [class.badge-success]="s.isClosed"
            [class.badge-warning]="!s.isClosed">
            {{ (s.isClosed ? 'CASH_BOX.MONTH_CLOSED' : 'CASH_BOX.MONTH_OPEN') | translate }}
          </span>
        </div>

        <div class="grid gap-6 lg:grid-cols-2">
          <!-- Cash right now and progress towards the loan -->
          <div>
            <div class="text-sm text-base-content/60">{{ 'CASH_BOX.CASH_NOW' | translate }}</div>
            <div class="text-4xl font-bold tracking-tight mt-1" [class.text-error]="s.cashNow < 0">
              {{ s.cashNow | number:'1.0-0' }} Gs
            </div>

            <div class="mt-6">
              <div class="flex flex-wrap items-baseline justify-between gap-x-4 text-sm mb-2">
                <span class="text-base-content/70">
                  {{ 'CASH_BOX.LOAN_OF_MONTH' | translate }}
                  @if (s.loanMemberName) { &middot; <strong>{{ s.loanMemberName }}</strong> }
                </span>
                <span class="font-semibold whitespace-nowrap">{{ s.loanAmount | number:'1.0-0' }} Gs</span>
              </div>
              @if (!s.isClosed) {
                <progress class="progress w-full"
                  [class.progress-primary]="s.missingForLoan > 0"
                  [class.progress-success]="s.missingForLoan === 0"
                  [value]="loanProgress()" max="100"
                  [attr.aria-label]="'CASH_BOX.LOAN_OF_MONTH' | translate"></progress>
              }
              <div class="text-sm mt-2">
                @if (s.isClosed) {
                  <span class="text-base-content/70">{{ 'CASH_BOX.LOAN_COVERED_CLOSED' | translate }}</span>
                } @else if (s.missingForLoan > 0) {
                  {{ 'CASH_BOX.MISSING_FOR_LOAN' | translate }}
                  <strong class="whitespace-nowrap">{{ s.missingForLoan | number:'1.0-0' }} Gs</strong>
                } @else {
                  <strong>{{ 'CASH_BOX.LOAN_REACHED' | translate }}</strong>
                }
              </div>
            </div>
          </div>

          <!-- How that figure is made up, and what will be left -->
          <dl class="text-sm lg:border-l lg:border-base-300 lg:pl-6">
            <div class="flex justify-between gap-4 py-1.5">
              <dt class="text-base-content/70">{{ 'CASH_BOX.OPENING_BALANCE' | translate }}</dt>
              <dd class="font-medium whitespace-nowrap">{{ s.openingBalance | number:'1.0-0' }} Gs</dd>
            </div>
            <div class="flex justify-between gap-4 py-1.5">
              <dt class="text-base-content/70">
                {{ 'CASH_BOX.COLLECTED' | translate: { paid: paid().length, total: s.payments.length } }}
              </dt>
              <dd class="font-medium whitespace-nowrap">+ {{ s.collectedAmount | number:'1.0-0' }} Gs</dd>
            </div>
            @if (s.otherMovementsNet !== 0) {
              <div class="flex justify-between gap-4 py-1.5">
                <dt class="text-base-content/70">{{ 'CASH_BOX.OTHER_MOVEMENTS' | translate }}</dt>
                <dd class="font-medium whitespace-nowrap">
                  {{ s.otherMovementsNet < 0 ? '-' : '+' }} {{ abs(s.otherMovementsNet) | number:'1.0-0' }} Gs
                </dd>
              </div>
            }
            @if (!s.isClosed) {
              <div class="flex justify-between gap-4 py-1.5 border-t border-base-300 font-semibold">
                <dt>{{ 'CASH_BOX.CASH_NOW' | translate }}</dt>
                <dd class="whitespace-nowrap">{{ s.cashNow | number:'1.0-0' }} Gs</dd>
              </div>
              <div class="flex justify-between gap-4 py-1.5">
                <dt class="text-base-content/70">
                  {{ 'CASH_BOX.PENDING' | translate: { count: pending().length } }}
                </dt>
                <dd class="font-medium whitespace-nowrap">+ {{ s.pendingAmount | number:'1.0-0' }} Gs</dd>
              </div>
            }
            <div class="flex justify-between gap-4 py-1.5">
              <dt class="text-base-content/70">{{ 'CASH_BOX.LOAN_OF_MONTH' | translate }}</dt>
              <dd class="font-medium whitespace-nowrap">- {{ s.loanAmount | number:'1.0-0' }} Gs</dd>
            </div>
            <div class="flex justify-between gap-4 pt-2 mt-1 border-t border-base-300 text-base font-bold">
              <dt>{{ (s.isClosed ? 'CASH_BOX.FINAL_BALANCE' : 'CASH_BOX.PROJECTED_BALANCE') | translate }}</dt>
              <dd class="whitespace-nowrap"
                [class.text-success]="s.projectedBalance >= 0"
                [class.text-error]="s.projectedBalance < 0">
                {{ s.projectedBalance | number:'1.0-0' }} Gs
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <!-- Who paid and who is missing -->
      <div class="grid md:grid-cols-2 gap-x-6 gap-y-5 border-t border-base-300 p-5">
        @for (list of lists(); track list.title) {
          <div>
            <div class="flex items-center gap-2 mb-2 text-sm font-semibold">
              {{ list.title | translate }}
              <span class="badge badge-sm" [class.badge-success]="list.isPaid" [class.badge-warning]="!list.isPaid">
                {{ list.payments.length }}
              </span>
            </div>
            <ul class="text-sm">
              @for (p of list.payments; track p.id) {
                <li class="flex justify-between gap-4 py-1.5 border-b border-base-300 last:border-b-0">
                  <span class="min-w-0 truncate">{{ p.memberName }}</span>
                  <span class="whitespace-nowrap">
                    @if (p.paidAt) { <span class="text-xs text-base-content/60 mr-2">{{ p.paidAt | date:'dd/MM' }}</span> }
                    <span class="font-medium">{{ p.amount | number:'1.0-0' }} Gs</span>
                  </span>
                </li>
              } @empty {
                <li class="py-1.5 text-base-content/60">
                  {{ (list.isPaid ? 'CASH_BOX.NOBODY_PAID' : 'CASH_BOX.NOBODY_PENDING') | translate }}
                </li>
              }
            </ul>
          </div>
        }
      </div>
    </div>
  `,
})
export class CurrentMonthSummaryComponent {
  readonly summary = input.required<CashCurrentMonth>();
  readonly ruedaName = input('');

  readonly paid = computed(() => this.summary().payments.filter(p => p.isPaid));
  readonly pending = computed(() => this.summary().payments.filter(p => !p.isPaid));

  readonly lists = computed(() => [
    { title: 'CASH_BOX.WHO_PAID', isPaid: true, payments: this.paid() },
    { title: 'CASH_BOX.WHO_PENDING', isPaid: false, payments: this.pending() },
  ]);

  readonly loanProgress = computed(() => {
    const { cashNow, loanAmount } = this.summary();
    if (loanAmount <= 0) return 100;
    return Math.min(100, Math.max(0, (cashNow / loanAmount) * 100));
  });

  readonly abs = Math.abs;
}
