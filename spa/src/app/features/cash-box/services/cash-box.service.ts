import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { CashBalance, CashCurrentMonth, CashMovement, CreateMovementRequest, UpdateMovementRequest } from '../models/cash-box.model';

@Injectable({ providedIn: 'root' })
export class CashBoxService {
  private readonly api = inject(ApiService);

  balance = signal<CashBalance>({ totalIn: 0, totalOut: 0, balance: 0 });
  movements = signal<CashMovement[]>([]);
  /** Null when the group has no active rueda or no month was generated yet. */
  currentMonth = signal<CashCurrentMonth | null>(null);
  currentMonthLoading = signal(false);
  loading = signal(false);

  loadBalance(groupId: string): void {
    this.api.get<CashBalance>(`groups/${groupId}/cash-box/balance`).subscribe({
      next: data => this.balance.set(data),
    });
  }

  loadCurrentMonth(groupId: string): void {
    this.currentMonthLoading.set(true);
    this.api.get<CashCurrentMonth | null>(`groups/${groupId}/cash-box/current-month`).subscribe({
      next: data => { this.currentMonth.set(data); this.currentMonthLoading.set(false); },
      error: () => { this.currentMonth.set(null); this.currentMonthLoading.set(false); },
    });
  }

  loadMovements(groupId: string): void {
    this.loading.set(true);
    this.api.get<CashMovement[]>(`groups/${groupId}/cash-box/movements`).subscribe({
      next: data => { this.movements.set(data); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
  }

  addMovement(groupId: string, req: CreateMovementRequest): Observable<CashMovement> {
    return this.api.post<CashMovement>(`groups/${groupId}/cash-box/movements`, req).pipe(
      tap(m => {
        this.movements.update(list => [m, ...list]);
        this.loadBalance(groupId);
        this.loadCurrentMonth(groupId);
      }),
    );
  }

  updateMovement(groupId: string, id: string, req: UpdateMovementRequest): Observable<CashMovement> {
    return this.api.put<CashMovement>(`groups/${groupId}/cash-box/movements/${id}`, req).pipe(
      tap(updated => {
        this.movements.update(list => list.map(m => m.id === id ? updated : m));
        this.loadBalance(groupId);
        this.loadCurrentMonth(groupId);
      }),
    );
  }

  deleteMovement(groupId: string, id: string): Observable<void> {
    return this.api.delete<void>(`groups/${groupId}/cash-box/movements/${id}`).pipe(
      tap(() => {
        this.movements.update(list => list.filter(m => m.id !== id));
        this.loadBalance(groupId);
        this.loadCurrentMonth(groupId);
      }),
    );
  }
}
