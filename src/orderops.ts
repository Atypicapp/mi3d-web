import { settings } from './data';
import { SETTINGS_ID } from './models';
import { save } from './store';
import { STATUS_DATE, type DocKind, type Order } from './sales';
import { nowIso } from './models';

/** Guarda el pedido. Si es nuevo le da el siguiente número de presupuesto. */
export async function saveOrder(o: Order): Promise<void> {
  const s = settings();
  if (!(o.number > 0)) {
    o.number = s.nextQuoteNumber;
    await save('settings', { ...s, nextQuoteNumber: o.number + 1 }, SETTINGS_ID);
  } else if (o.number >= s.nextQuoteNumber) {
    await save('settings', { ...s, nextQuoteNumber: o.number + 1 }, SETTINGS_ID);
  }
  await save('order', o, o.id);
}

/** Albarán y proforma toman número la primera vez que se generan. El presupuesto ya lo tiene. */
export async function ensureDocNumber(o: Order, kind: DocKind): Promise<void> {
  const s = settings();
  if (kind === 'deliveryNote' && !o.deliveryNoteNumber) {
    o.deliveryNoteNumber = s.nextDeliveryNoteNumber;
    await save('settings', { ...s, nextDeliveryNoteNumber: o.deliveryNoteNumber + 1 }, SETTINGS_ID);
    await save('order', o, o.id);
  } else if (kind === 'proforma' && !o.proformaNumber) {
    o.proformaNumber = s.nextProformaNumber;
    await save('settings', { ...s, nextProformaNumber: o.proformaNumber + 1 }, SETTINGS_ID);
    await save('order', o, o.id);
  }
}

/** Cambia el estado y rellena la fecha de ese estado si estaba vacía. */
export function setStatus(o: Order, status: string): void {
  o.status = status;
  const key = STATUS_DATE[status];
  if (key && !o[key]) o[key] = nowIso();
}
