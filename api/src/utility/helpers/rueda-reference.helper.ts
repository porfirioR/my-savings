import { toReferenceUuid } from './uuid.helper';

/** Reference of the automatic caja movement that records a month's full collection. */
export function ruedaCollectionReferenceId(ruedaId: string, month: number, year: number): string {
  return toReferenceUuid(`rueda:${ruedaId}:${month}/${year}`);
}

/** Reference of the automatic caja movement that records a month's loan disbursement. */
export function ruedaDisbursementReferenceId(ruedaId: string, month: number, year: number): string {
  return toReferenceUuid(`disburse:${ruedaId}:${month}/${year}`);
}
