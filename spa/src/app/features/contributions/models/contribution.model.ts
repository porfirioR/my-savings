export interface ContributionColumn {
  id: string;
  type: 'rueda' | 'manual';
  label: string;
  monthlyAmount: number;
  memberCount: number | null;
  position: number;
  status?: 'active' | 'completed';
}

export interface MemberContributionRow {
  memberId: string;
  memberName: string;
  isActive: boolean;
  values: Record<string, number>;
  total: number;
}

export interface ContributionsMatrix {
  columns: ContributionColumn[];
  rows: MemberContributionRow[];
}

export interface ContributionPeriod {
  id: string;
  groupId: string;
  name: string;
  monthlyContributionAmount: number;
  memberCount: number | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateContributionPeriodRequest {
  name: string;
  monthlyContributionAmount: number;
  position: number;
  memberCount?: number;
}

export interface UpdateContributionPeriodRequest {
  name?: string;
  monthlyContributionAmount?: number;
  memberCount?: number;
  position?: number;
}

export interface UpsertManualContributionRequest {
  memberId: string;
  contributionPeriodId: string;
  amount: number;
  description?: string;
}

export interface AccumulatedContributionBreakdownItem {
  columnId: string;
  label: string;
  amount: number;
  /** Only for the active rueda: how the amount is made up through the exit month. */
  monthlyAmount: number | null;
  months: number | null;
  /** Months counted in the amount that are not paid yet. */
  pendingMonths: { month: number; year: number }[];
}

export interface AccumulatedContributions {
  total: number;
  breakdown: AccumulatedContributionBreakdownItem[];
}
