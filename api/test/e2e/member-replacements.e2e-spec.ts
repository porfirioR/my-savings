import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/app.helper';
import { api, createGroup, createMembers, createRueda } from './helpers/api.helper';
import { deleteTestGroup } from './helpers/cleanup.helper';

describe('Member replacement in parallel with the outgoing member (e2e)', () => {
  let app: INestApplication;
  let groupId: string;
  let ruedaId: string;
  let outgoingId: string;

  beforeAll(async () => {
    app = await createTestApp();
    groupId = (await createGroup(app, 'REPLACEMENT-PARALLEL')).id;
    const members = await createMembers(app, groupId, 3);
    outgoingId = members[2].id;
    ruedaId = (await createRueda(app, groupId, members, { loanAmount: 90_000, contributionAmount: 10_000 })).id;
    await api(app).post(`/api/groups/${groupId}/ruedas/${ruedaId}/payments/generate`, { month: 1, year: 2024 });
  });

  afterAll(async () => {
    await deleteTestGroup(groupId);
    await app.close();
  });

  it('counts contributions through the exit month and reports the unpaid ones', async () => {
    const res = await api(app).get(`/api/groups/${groupId}/contributions/accumulated/${outgoingId}?month=2&year=2024`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(20_000);
    expect(res.body.breakdown[0]).toMatchObject({
      monthlyAmount: 10_000,
      months: 2,
      pendingMonths: [{ month: 1, year: 2024 }, { month: 2, year: 2024 }],
    });
  });

  it('lays the buy-in out backwards from its last month and keeps the outgoing member on the lists', async () => {
    const res = await api(app).post(`/api/groups/${groupId}/member-replacements`, {
      outgoingMemberId: outgoingId,
      leftMonth: 2, leftYear: 2024,
      accumulatedContributions: 20_000, remainingLoanBalance: 0,
      incomingFirstName: 'Nueva', incomingLastName: 'Test',
      outgoingMonthlyAmount: 10_000,
      incomingTotalAmount: 20_000, incomingInstallments: 2,
      incomingEndMonth: 2, incomingEndYear: 2024,
    });
    expect(res.status).toBe(201);
    expect(res.body.schedule.map((s: any) => [s.month, s.incomingAmount, s.outgoingAmount])).toEqual([
      [1, 10_000, 0],
      [2, 10_000, 0],
    ]);

    const payers = async (month: number) =>
      (await api(app).post(`/api/groups/${groupId}/ruedas/${ruedaId}/payments/generate`, { month, year: 2024 }))
        .body.map((p: any) => p.memberId);
    const incomingId = res.body.replacement.incomingMemberId;

    const exitMonth = await payers(2);
    expect(exitMonth).toContain(outgoingId);
    expect(exitMonth).not.toContain(incomingId);

    const nextMonth = await payers(3);
    expect(nextMonth).toContain(incomingId);
    expect(nextMonth).not.toContain(outgoingId);
  });
});

describe('Contributions of a member who bought in after the exit (e2e)', () => {
  let app: INestApplication;
  let groupId: string;

  beforeAll(async () => {
    app = await createTestApp();
    groupId = (await createGroup(app, 'REPLACEMENT-CONTRIBUTIONS')).id;
  });

  afterAll(async () => {
    await deleteTestGroup(groupId);
    await app.close();
  });

  it('counts each month once, both during the buy-in and after it is completed', async () => {
    const members = await createMembers(app, groupId, 3);
    const rueda = await createRueda(app, groupId, members, { loanAmount: 90_000, contributionAmount: 10_000 });
    const payments = `/api/groups/${groupId}/ruedas/${rueda.id}/payments`;
    const payMonth = async (month: number) => {
      await api(app).post(`${payments}/generate`, { month, year: 2024 });
      await api(app).post(`${payments}/mark-all-paid`, { month, year: 2024 });
    };

    await payMonth(1);
    const created = await api(app).post(`/api/groups/${groupId}/member-replacements`, {
      outgoingMemberId: members[2].id,
      leftMonth: 1, leftYear: 2024,
      accumulatedContributions: 10_000, remainingLoanBalance: 0,
      incomingFirstName: 'Nueva', incomingLastName: 'Test',
      outgoingMonthlyAmount: 10_000,
      incomingTotalAmount: 20_000, incomingInstallments: 1,
    });
    expect(created.status).toBe(201);
    const incomingId = created.body.replacement.incomingMemberId;
    const total = async () =>
      (await api(app).get(`/api/groups/${groupId}/contributions`)).body.rows
        .find((r: any) => r.memberId === incomingId).total;

    // February is covered by the buy-in: the list payment alone adds nothing
    await payMonth(2);
    expect(await total()).toBe(0);

    await api(app).put(`/api/groups/${groupId}/member-replacements/schedule/${created.body.schedule[0].id}/mark`, {
      side: 'incoming', paid: true,
    });
    expect(await total()).toBe(20_000);
  });
});
