import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { CashBoxService } from '../../services/cash-box.service';
import { CashMovement } from '../../models/cash-box.model';
import { AddMovementDialogComponent } from '../add-movement-dialog/add-movement-dialog.component';
import { CurrentMonthSummaryComponent } from '../current-month-summary/current-month-summary.component';
import { ToastService } from '../../../../core/services/toast.service';
import { RuedasService } from '../../../ruedas/services/ruedas.service';
import { Rueda } from '../../../ruedas/models/rueda.model';
import { RuedaLabelPipe } from '../../../ruedas/pipes/rueda-label.pipe';

@Component({
  selector: 'app-cash-box',
  standalone: true,
  imports: [DecimalPipe, TranslateModule, AddMovementDialogComponent, CurrentMonthSummaryComponent],
  template: `
    <div>
      <div class="flex items-center justify-between mb-2">
        <h2 class="text-2xl font-bold tracking-tight">{{ 'CASH_BOX.TITLE' | translate }}</h2>
        <button class="btn btn-primary btn-sm" (click)="openCreateModal()">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
          </svg>
          {{ 'CASH_BOX.ADD_MOVEMENT' | translate }}
        </button>
      </div>
      <div class="divider mt-0 mb-6"></div>

      <!-- Current month of the active rueda -->
      @if (service.currentMonth(); as current) {
        <app-current-month-summary [summary]="current" [ruedaName]="currentRuedaName()" />
      } @else if (service.currentMonthLoading()) {
        <div class="skeleton h-80 w-full mb-6"></div>
      } @else {
        <!-- No month in progress: the ledger balance is the real cash -->
        <div class="stats stats-vertical md:stats-horizontal shadow w-full mb-6">
          <div class="stat">
            <div class="stat-title">{{ 'CASH_BOX.TYPE_IN' | translate }}</div>
            <div class="stat-value text-success text-xl">{{ service.balance().totalIn | number:'1.0-0' }} Gs</div>
          </div>
          <div class="stat">
            <div class="stat-title">{{ 'CASH_BOX.TYPE_OUT' | translate }}</div>
            <div class="stat-value text-error text-xl">{{ service.balance().totalOut | number:'1.0-0' }} Gs</div>
          </div>
          <div class="stat">
            <div class="stat-title">{{ 'CASH_BOX.BALANCE' | translate }}</div>
            <div class="stat-value text-xl"
              [class.text-success]="service.balance().balance >= 0"
              [class.text-error]="service.balance().balance < 0">
              {{ service.balance().balance | number:'1.0-0' }} Gs
            </div>
          </div>
        </div>
      }

      <!-- Movements list -->
      <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-3">
        <h3 class="font-semibold text-base">{{ 'CASH_BOX.HISTORY' | translate }}</h3>
        @if (service.currentMonth()) {
          <div class="flex flex-wrap gap-x-4 text-xs text-base-content/60">
            <span>{{ 'CASH_BOX.HISTORY_IN' | translate }}: {{ service.balance().totalIn | number:'1.0-0' }} Gs</span>
            <span>{{ 'CASH_BOX.HISTORY_OUT' | translate }}: {{ service.balance().totalOut | number:'1.0-0' }} Gs</span>
          </div>
        }
      </div>

      @if (service.loading()) {
        <div class="flex justify-center py-16">
          <span class="loading loading-spinner loading-lg text-primary"></span>
        </div>
      } @else if (sortedMovements().length === 0) {
        <div class="text-center py-16 text-base-content/50 text-sm">
          {{ 'CASH_BOX.EMPTY' | translate }}
        </div>
      } @else {
        <div class="space-y-2">
          @for (group of groupedByRueda(); track group[0]) {
            <div class="collapse collapse-arrow border border-base-300 rounded-lg">
              <input type="checkbox" />
              <div class="collapse-title font-medium bg-base-200">
                <div class="flex items-center justify-between gap-3">
                  <span class="flex flex-wrap items-center gap-2">
                    {{ groupTitle(group[0]) }}
                    @if (isActiveRueda(group[0])) {
                      <span class="badge badge-sm badge-primary badge-outline">{{ 'RUEDAS.STATUS_ACTIVE' | translate }}</span>
                    }
                  </span>
                  <div class="flex flex-col items-end sm:flex-row sm:gap-4 text-sm whitespace-nowrap mr-4 sm:mr-8">
                    <span class="text-success">+ {{ group[1].totalIn | number:'1.0-0' }} Gs</span>
                    <span class="text-error">- {{ group[1].totalOut | number:'1.0-0' }} Gs</span>
                  </div>
                </div>
              </div>
              <div class="collapse-content">
                <div class="overflow-x-auto mt-3">
                  <table class="table table-sm w-full text-sm">
                    <thead>
                      <tr class="bg-base-200">
                        <th>{{ 'CASH_BOX.DATE' | translate }}</th>
                        <th>{{ 'CASH_BOX.TYPE' | translate }}</th>
                        <th>{{ 'CASH_BOX.DESCRIPTION' | translate }}</th>
                        <th>{{ 'CASH_BOX.CATEGORY' | translate }}</th>
                        <th class="text-right">{{ 'CASH_BOX.AMOUNT' | translate }}</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (m of group[1].movements; track m.id) {
                        <tr class="hover:bg-base-200/50">
                          <td class="text-base-content/60 whitespace-nowrap">{{ 'MONTHS.' + m.month | translate }} {{ m.year }}</td>
                          <td>
                            <span class="badge badge-xs badge-outline"
                              [class.badge-success]="m.type === 'in'"
                              [class.badge-error]="m.type === 'out'">
                              {{ (m.type === 'in' ? 'CASH_BOX.TYPE_IN' : 'CASH_BOX.TYPE_OUT') | translate }}
                            </span>
                          </td>
                          <td>{{ describe(m) }}</td>
                          <td class="text-base-content/60">
                            {{ m.category ? ('CASH_BOX.CATEGORY_' + m.category | translate) : '-' }}
                          </td>
                          <td class="text-right font-semibold whitespace-nowrap"
                            [class.text-success]="m.type === 'in'"
                            [class.text-error]="m.type === 'out'">
                            {{ m.type === 'out' ? '-' : '+' }}{{ m.amount | number:'1.0-0' }} Gs
                          </td>
                          <td class="text-right whitespace-nowrap">
                            @if (m.sourceType === 'manual') {
                              @if (deletingId() === m.id) {
                                <span class="text-xs text-error mr-1">{{ 'CASH_BOX.DELETE_CONFIRM_Q' | translate }}</span>
                                <button class="btn btn-error btn-xs mr-1" [disabled]="deleting()" (click)="confirmDelete(m.id)">
                                  @if (deleting()) { <span class="loading loading-spinner loading-xs"></span> }
                                  {{ 'APP.YES' | translate }}
                                </button>
                                <button class="btn btn-ghost btn-xs" (click)="cancelDelete()">{{ 'APP.NO' | translate }}</button>
                              } @else {
                                <button class="btn btn-ghost btn-xs" (click)="openEditModal(m)">
                                  {{ 'APP.EDIT' | translate }}
                                </button>
                                <button class="btn btn-ghost btn-xs text-error" (click)="askDelete(m.id)">
                                  {{ 'APP.DELETE' | translate }}
                                </button>
                              }
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          }
        </div>
      }
    </div>

    <app-add-movement-dialog
      [show]="showModal()"
      [groupId]="groupId"
      [editMovement]="editingMovement()"
      (closed)="closeModal()"
      (saved)="closeModal()" />
  `,
})
export class CashBoxComponent implements OnInit {
  readonly service = inject(CashBoxService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly ruedasService = inject(RuedasService);
  private readonly translate = inject(TranslateService);
  private readonly ruedaLabel = new RuedaLabelPipe();

  groupId = '';
  showModal = signal(false);
  editingMovement = signal<CashMovement | null>(null);
  deletingId = signal<string | null>(null);
  deleting = signal(false);

  sortedMovements = computed(() =>
    [...this.service.movements()].sort((a, b) => {
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    }),
  );

  groupedByRueda = computed(() => {
    const groups = new Map<string, { movements: CashMovement[]; totalIn: number; totalOut: number }>();

    for (const m of this.sortedMovements()) {
      const ruedaMatch = m.description?.match(/Rueda (\d+)/);
      const isParallelLoan = m.category === 'parallel_loan_payment' || m.category === 'parallel_loan_disbursement';
      const isMemberChange = m.category === 'member_exit' || m.category === 'member_entry';
      const key = ruedaMatch
        ? `Rueda ${ruedaMatch[1]}`
        : isParallelLoan
          ? 'CASH_BOX.GROUP_PARALLEL_LOANS'
          : isMemberChange
            ? 'CASH_BOX.GROUP_MEMBER_CHANGES'
            : 'CASH_BOX.GROUP_OTHERS';

      if (!groups.has(key)) {
        groups.set(key, { movements: [], totalIn: 0, totalOut: 0 });
      }

      const group = groups.get(key)!;
      group.movements.push(m);
      if (m.type === 'in') group.totalIn += m.amount;
      else group.totalOut += m.amount;
    }

    return Array.from(groups.entries()).sort((a, b) => this.groupRank(a[0]) - this.groupRank(b[0]));
  });

  currentRuedaName = computed(() => {
    const current = this.service.currentMonth();
    const rueda = this.ruedasService.ruedas().find(r => r.id === current?.ruedaId);
    return this.ruedaLabel.transform(rueda);
  });

  /** Group's ruedas indexed by number, to show their custom name instead of "Rueda N". */
  private ruedaByNumber = computed(() => {
    const map = new Map<number, Rueda>();
    for (const r of this.ruedasService.ruedas()) {
      if (r.groupId === this.groupId) map.set(r.ruedaNumber, r);
    }
    return map;
  });

  private ruedaNumberOf(key: string): number | null {
    const match = key.match(/^Rueda (\d+)$/);
    return match ? +match[1] : null;
  }

  isActiveRueda(key: string): boolean {
    const num = this.ruedaNumberOf(key);
    return num !== null && this.ruedaByNumber().get(num)?.status === 'active';
  }

  /** Active rueda first, then the other ruedas from newest to oldest, then the remaining groups. */
  private groupRank(key: string): number {
    if (this.isActiveRueda(key)) return -Infinity;
    const num = this.ruedaNumberOf(key);
    if (num !== null) return -num;
    return ['CASH_BOX.GROUP_PARALLEL_LOANS', 'CASH_BOX.GROUP_MEMBER_CHANGES', 'CASH_BOX.GROUP_OTHERS'].indexOf(key) + 1;
  }

  private ruedaLabelFor(num: number): string | null {
    const rueda = this.ruedaByNumber().get(num);
    return rueda ? this.ruedaLabel.transform(rueda) : null;
  }

  groupTitle(key: string): string {
    const num = this.ruedaNumberOf(key);
    if (num !== null) return this.ruedaLabelFor(num) ?? key;
    return this.translate.instant(key);
  }

  /** Automatic movements store "Rueda N - ..." in their description; swap in the custom name. */
  describe(m: CashMovement): string {
    if (!m.description) return '';
    return m.description.replace(/^Rueda (\d+)(?=\s|$)/, (orig, n) => this.ruedaLabelFor(+n) ?? orig);
  }

  ngOnInit(): void {
    this.groupId = this.route.snapshot.parent?.paramMap.get('groupId') ?? '';
    this.service.currentMonth.set(null);
    this.service.loadCurrentMonth(this.groupId);
    this.service.loadBalance(this.groupId);
    this.service.loadMovements(this.groupId);
    this.ruedasService.loadByGroup(this.groupId);
  }

  openCreateModal(): void {
    this.editingMovement.set(null);
    this.showModal.set(true);
  }

  openEditModal(movement: CashMovement): void {
    this.editingMovement.set(movement);
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
    this.editingMovement.set(null);
  }

  askDelete(id: string): void {
    this.deletingId.set(id);
  }

  cancelDelete(): void {
    this.deletingId.set(null);
  }

  confirmDelete(id: string): void {
    this.deleting.set(true);
    this.service.deleteMovement(this.groupId, id).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.deleting.set(false);
        this.toast.success('TOAST.MOVEMENT_DELETED');
      },
      error: () => {
        this.deleting.set(false);
        this.toast.error('TOAST.MOVEMENT_DELETE_ERROR');
      },
    });
  }
}
