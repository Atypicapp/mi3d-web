import { label } from '../models';
import { ORDER_STATUSES, PRIORITIES, type Order } from '../sales';
import { h } from '../ui';

/** Etiqueta de color con el estado del pedido (y su prioridad, si corre prisa). */
export const statusBadge = (status: string): HTMLElement => h('span', { class: `badge ${status}` }, label(ORDER_STATUSES, status));
export const priorityBadge = (o: Order): HTMLElement | null =>
  o.priority === 'urgent' || o.priority === 'high' ? h('span', { class: 'badge urgent' }, label(PRIORITIES, o.priority)) : null;
