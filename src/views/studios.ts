import { STUDIO } from '../config';
import { toast } from '../toast';
import { THEME_COLORS, addStudio, currentStudioEntry, deleteStudio, loadStudios, nextColor, studios, switchStudio, updateStudio, type StudioEntry } from '../studios';
import { h, openForm, type Field } from '../ui';

const dot = (hex: string): HTMLElement => h('span', { class: 'swatch', style: `background:${hex};border-radius:50%` });

function colorField(current = ''): Field {
  const choices = THEME_COLORS.map((c) => ({ value: c.hex, label: c.name }));
  if (current && !choices.some((c) => c.value.toUpperCase() === current.toUpperCase())) choices.push({ value: current, label: `Personalizado (${current})` });
  return { key: 'colorHex', label: 'Color del estudio', type: 'select', choices };
}

export function studiosView(): HTMLElement {
  const body = h('div', { class: 'list' });

  const paint = () => {
    const cur = currentStudioEntry();
    body.replaceChildren(
      ...studios().map((e) => {
        const isCurrent = e.id === STUDIO;
        return h(
          'div',
          { class: 'row' },
          dot(e.colorHex),
          h('span', { class: 'row-main' }, h('strong', {}, e.name), h('small', {}, isCurrent ? 'Estudio abierto ahora' : e.legacy ? 'Estudio principal' : '')),
          h(
            'span',
            { class: 'row-side' },
            isCurrent ? h('small', { class: 'ok' }, '✓ Abierto') : h('button', { class: 'btn primary', type: 'button', onclick: () => switchStudio(e.id) }, 'Abrir'),
            h('button', { class: 'btn', type: 'button', onclick: () => edit(e) }, 'Editar')
          )
        );
      })
    );
    title.textContent = `Estudios · ahora en «${cur.name}»`;
  };

  const edit = (e: StudioEntry) =>
    openForm<{ name: string; colorHex: string }>({
      title: 'Editar estudio',
      fields: [{ key: 'name', label: 'Nombre' }, colorField(e.colorHex)],
      initial: { name: e.name, colorHex: e.colorHex },
      onSave: async (v) => {
        try {
          await updateStudio(e.id, v.name, v.colorHex);
          toast('Estudio actualizado.');
          if (e.id === STUDIO) location.reload();
          else paint();
        } catch (err) {
          toast(`No se pudo guardar: ${(err as Error).message}`, 'error');
        }
      },
      onDelete:
        e.id === STUDIO || e.legacy
          ? undefined
          : async () => {
              if (!confirm(`Se borran todos los datos de «${e.name}» (pedidos, clientes, catálogos…). Quedan marcados como borrados en Supabase por si hiciera falta recuperarlos. ¿Seguir?`)) return;
              try {
                await deleteStudio(e.id);
                toast('Estudio borrado.');
                paint();
              } catch (err) {
                toast(`No se pudo borrar: ${(err as Error).message}`, 'error');
              }
            }
    });

  const create = () =>
    openForm<{ name: string; colorHex: string }>({
      title: 'Nuevo estudio',
      fields: [{ key: 'name', label: 'Nombre' }, colorField()],
      initial: { name: '', colorHex: nextColor() },
      extra: [h('p', { class: 'muted' }, 'Empezará vacío, con su propio color. Después puedes cambiarlo todo en Ajustes del estudio.')],
      onSave: async (v) => {
        if (!v.name.trim()) return void toast('Ponle un nombre al estudio.', 'error');
        try {
          const e = await addStudio(v.name, v.colorHex);
          toast('Estudio creado.');
          if (confirm(`¿Abrir «${e.name}» ahora?`)) switchStudio(e.id);
          else paint();
        } catch (err) {
          toast(`No se pudo crear: ${(err as Error).message}`, 'error');
        }
      }
    });

  const title = h('p', { class: 'muted' }, '');
  paint();
  void loadStudios().then(paint);

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Estudios'), h('button', { class: 'btn primary', type: 'button', onclick: create }, 'Añadir')),
    title,
    body,
    h('p', { class: 'muted' }, 'Cada estudio tiene sus propios datos, ajustes, color, catálogos y web. Al abrir otro, la app se recarga. Cada móvil u ordenador recuerda el estudio que tenía abierto.')
  );
}
