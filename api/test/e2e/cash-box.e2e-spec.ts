import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/app.helper';
import { api, createGroup, createMembers, createRueda } from './helpers/api.helper';
import { deleteTestGroup } from './helpers/cleanup.helper';

describe('CashBoxController (e2e)', () => {
  let app: INestApplication;
  let groupId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const group = await createGroup(app, 'CASHBOX-CRUD');
    groupId = group.id;
  });

  afterAll(async () => {
    await deleteTestGroup(groupId);
    await app.close();
  });

  describe('GET /api/groups/:groupId/cash-box/balance', () => {
    it('returns zero balance for a new group', async () => {
      const res = await api(app).get(`/api/groups/${groupId}/cash-box/balance`);
      expect(res.status).toBe(200);
      expect(res.body.balance).toBe(0);
      expect(res.body.totalIn).toBe(0);
      expect(res.body.totalOut).toBe(0);
    });
  });

  describe('GET /api/groups/:groupId/cash-box/movements', () => {
    it('returns empty array for a new group', async () => {
      const res = await api(app).get(`/api/groups/${groupId}/cash-box/movements`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('POST /api/groups/:groupId/cash-box/movements', () => {
    it('creates a manual IN movement and returns 201', async () => {
      const res = await api(app).post(`/api/groups/${groupId}/cash-box/movements`, {
        type: 'in',
        category: 'adjustment',
        amount: 100_000,
        month: 1,
        year: 2025,
        description: 'Ingreso manual test',
      });
      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      expect(res.body.amount).toBe(100_000);
      expect(res.body.type).toBe('in');
      expect(res.body.sourceType).toBe('manual');
    });

    it('creates a manual OUT movement', async () => {
      const res = await api(app).post(`/api/groups/${groupId}/cash-box/movements`, {
        type: 'out',
        category: 'adjustment',
        amount: 50_000,
        month: 2,
        year: 2025,
      });
      expect(res.status).toBe(201);
      expect(res.body.type).toBe('out');
    });

    it('returns 400 when amount is zero', async () => {
      const res = await api(app).post(`/api/groups/${groupId}/cash-box/movements`, {
        type: 'in',
        category: 'adjustment',
        amount: 0,
        month: 1,
        year: 2025,
      });
      expect(res.status).toBeGreaterThanOrEqual(400);
    });
  });

  describe('PUT /api/groups/:groupId/cash-box/movements/:id', () => {
    it('updates a manual movement', async () => {
      const created = await api(app).post(`/api/groups/${groupId}/cash-box/movements`, {
        type: 'in',
        category: 'adjustment',
        amount: 75_000,
        month: 3,
        year: 2025,
        description: 'Original',
      });
      expect(created.status).toBe(201);

      const res = await api(app).put(
        `/api/groups/${groupId}/cash-box/movements/${created.body.id}`,
        {
          type: 'in',
          category: 'adjustment',
          amount: 80_000,
          month: 3,
          year: 2025,
          description: 'Editado',
        },
      );
      expect(res.status).toBe(200);
      expect(res.body.amount).toBe(80_000);
      expect(res.body.description).toBe('Editado');
    });
  });

  describe('GET /api/groups/:groupId/cash-box/movements filtered', () => {
    it('returns only movements matching the given month and year', async () => {
      const group = await createGroup(app, 'CASHBOX-FILTER');

      await api(app).post(`/api/groups/${group.id}/cash-box/movements`, {
        type: 'in', category: 'adjustment', amount: 10_000, month: 1, year: 2025,
      });
      await api(app).post(`/api/groups/${group.id}/cash-box/movements`, {
        type: 'in', category: 'adjustment', amount: 20_000, month: 2, year: 2025,
      });
      await api(app).post(`/api/groups/${group.id}/cash-box/movements`, {
        type: 'out', category: 'adjustment', amount: 5_000, month: 1, year: 2025,
      });

      const res = await api(app).get(
        `/api/groups/${group.id}/cash-box/movements?month=1&year=2025`,
      );
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(2);
      expect(res.body.every((m: any) => m.month === 1 && m.year === 2025)).toBe(true);

      await deleteTestGroup(group.id);
    });
  });

  describe('GET /api/groups/:groupId/cash-box/current-month', () => {
    it('returns an empty body when there is no active rueda', async () => {
      const res = await api(app).get(`/api/groups/${groupId}/cash-box/current-month`);
      expect(res.status).toBe(200);
      expect(res.body?.ruedaId).toBeUndefined();
    });

    it('counts payments as they come in and discounts the loan when the month closes', async () => {
      const group = await createGroup(app, 'CASHBOX-CURRENT-MONTH');
      const members = await createMembers(app, group.id, 3);
      const rueda = await createRueda(app, group.id, members, { loanAmount: 100_000, contributionAmount: 50_000 });
      const payments = `/api/groups/${group.id}/ruedas/${rueda.id}/payments`;
      const current = async () => (await api(app).get(`/api/groups/${group.id}/cash-box/current-month`)).body;

      await api(app).post(`/api/groups/${group.id}/cash-box/movements`, {
        type: 'in', category: 'adjustment', amount: 30_000, month: 12, year: 2023,
      });
      await api(app).post(`/api/groups/${group.id}/cash-box/movements`, {
        type: 'out', category: 'adjustment', amount: 5_000, month: 1, year: 2024,
      });
      const list = (await api(app).post(`${payments}/generate`, { month: 1, year: 2024 })).body as {
        id: string; totalAmount: number;
      }[];
      const total = list.reduce((s, p) => s + p.totalAmount, 0);

      await api(app).post(`${payments}/${list[0].id}/mark-paid`, {});
      const collected = list[0].totalAmount;
      const open = await current();
      expect(open).toMatchObject({
        month: 1, year: 2024, isClosed: false,
        openingBalance: 30_000, otherMovementsNet: -5_000,
        collectedAmount: collected, pendingAmount: total - collected,
        loanAmount: 100_000,
        cashNow: 25_000 + collected,
        missingForLoan: Math.max(0, 75_000 - collected),
        projectedBalance: 25_000 + total - 100_000,
      });
      expect(open.payments.filter((p: any) => p.isPaid)).toHaveLength(1);

      await api(app).post(`${payments}/mark-all-paid`, { month: 1, year: 2024 });
      const closed = await current();
      const balance = (await api(app).get(`/api/groups/${group.id}/cash-box/balance`)).body.balance;
      expect(closed).toMatchObject({
        isClosed: true, pendingAmount: 0, missingForLoan: 0,
        openingBalance: 30_000, otherMovementsNet: -5_000,
      });
      expect(closed.cashNow).toBe(balance);
      expect(closed.projectedBalance).toBe(open.projectedBalance);

      await deleteTestGroup(group.id);
    });
  });

  describe('Balance reflects movements', () => {
    it('balance increases after IN movement', async () => {
      const group2 = await createGroup(app, 'CASHBOX-BALANCE');
      await api(app).post(`/api/groups/${group2.id}/cash-box/movements`, {
        type: 'in', category: 'adjustment', amount: 200_000, month: 1, year: 2025,
      });
      await api(app).post(`/api/groups/${group2.id}/cash-box/movements`, {
        type: 'out', category: 'adjustment', amount: 50_000, month: 1, year: 2025,
      });

      const res = await api(app).get(`/api/groups/${group2.id}/cash-box/balance`);
      expect(res.status).toBe(200);
      expect(res.body.balance).toBe(150_000);

      await deleteTestGroup(group2.id);
    });
  });
});
