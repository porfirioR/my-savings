import { toPeriod } from './period.helper';

/** A member who left a rueda slot, and the last month they still pay for it. */
export interface SlotHandover {
  slotPosition: number;
  memberId: string;
  memberName: string;
  leftMonth: number;
  leftYear: number;
}

/**
 * The slot is handed to the incoming member as soon as a replacement is
 * created, but the outgoing member keeps paying through their exit month.
 * Returns who left the slot if they still pay for the given month, or null
 * when the month belongs to the slot's current member. Handovers must come
 * oldest first (a slot can change hands more than once).
 */
export function findOutgoingPayer(
  handovers: SlotHandover[],
  slotPosition: number,
  month: number,
  year: number,
): SlotHandover | null {
  return handovers.find(
    (h) => h.slotPosition === slotPosition && toPeriod(month, year) <= toPeriod(h.leftMonth, h.leftYear),
  ) ?? null;
}
