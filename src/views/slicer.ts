import { catalogue } from '../data';
import { FILE_PREFIX, uploadBase64 } from '../files';
import { importFile, makeJob, plateGrams, plateTitle, type ImportResult } from '../slicer';
import { save } from '../store';
import { duration, h, lock, num } from '../ui';

/** Abre el selector de archivos y, con el resultado, la hoja para elegir placas y crear el cálculo. */
export function pickSlicerFile(): void {
  const input = h('input', { type: 'file', accept: '.3mf,.gcode,.gco,.g,application/octet-stream', style: 'display:none' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    const wait = notice(`Leyendo ${file.name}…`);
    try {
      const result = await importFile(file);
      wait.remove();
      openSheet(result);
    } catch (e) {
      wait.remove();
      alert(e instanceof Error ? e.message : 'No se ha podido leer el archivo.');
    }
  });
  document.body.append(input);
  input.click();
}

function notice(text: string): HTMLElement {
  const el = h('div', { class: 'overlay' }, h('div', { class: 'sheet' }, h('p', { class: 'empty' }, text)));
  document.body.append(el);
  return el;
}

function openSheet(result: ImportResult): void {
  const selected = new Set(result.plates.map((p) => p.index));
  const list = h('div', { class: 'stack' });
  const createBtn = h('button', { class: 'btn primary', type: 'button' }, 'Crear cálculo');

  const close = () => {
    overlay.remove();
    lock.busy = false;
  };

  const paint = () => {
    list.replaceChildren(
      ...result.plates.map((p) =>
        h(
          'label',
          { class: 'subcard plate' },
          h(
            'div',
            { class: 'subcard-head' },
            h('input', {
              type: 'checkbox',
              checked: selected.has(p.index),
              onchange: (e: Event) => {
                if ((e.target as HTMLInputElement).checked) selected.add(p.index);
                else selected.delete(p.index);
                createBtn.toggleAttribute('disabled', selected.size === 0);
              }
            }),
            p.thumbnail ? h('img', { class: 'thumb', src: `data:image/png;base64,${p.thumbnail}`, alt: '' }) : null,
            h('strong', {}, plateTitle(p))
          ),
          p.objects.length ? h('small', { class: 'muted' }, p.objects.join(', ')) : null,
          h('div', { class: 'line' }, h('span', {}, 'Tiempo'), h('span', {}, p.minutes !== null ? duration(p.minutes) : '—')),
          h('div', { class: 'line' }, h('span', {}, 'Material'), h('span', {}, result.isSliced ? `${num(plateGrams(p), 1)} g` : '—')),
          h(
            'div',
            { class: 'subcard-head' },
            ...p.filaments.map((f) => h('span', { class: 'chip-fil', title: f.parts.join(', ') }, h('i', { class: 'swatch small', style: `background:${f.colorHex}` }), `${f.type || 'Filamento'}${f.grams > 0 ? ' · ' + num(f.grams, 1) + ' g' : ''}`))
          )
        )
      )
    );
  };

  createBtn.addEventListener('click', async () => {
    createBtn.setAttribute('disabled', '');
    createBtn.textContent = 'Creando…';
    const cat = catalogue();
    const plates = result.plates.filter((p) => selected.has(p.index));
    const printerID = cat.settings.defaultPrinterID ?? cat.printers[0]?.id ?? null;
    const job = makeJob(result, plates, cat.settings, cat.filaments, printerID);
    const thumb = plates.find((p) => p.thumbnail)?.thumbnail;
    if (thumb) {
      const path = `img/jobs/${job.id}.png`;
      try {
        await uploadBase64(path, thumb);
        job.thumbnail = FILE_PREFIX + path;
      } catch {
        job.thumbnail = null; // sin red o sin permiso: el cálculo se crea igual, sin miniatura
      }
    }
    await save('job', job, job.id);
    close();
    location.hash = `#/calcular/${job.id}`;
  });

  paint();
  const overlay = h(
    'div',
    { class: 'overlay', onclick: (e: Event) => e.target === overlay && close() },
    h(
      'div',
      { class: 'sheet' },
      h('h2', {}, 'Importar del laminador'),
      h('p', { class: 'muted' }, [result.fileName, result.slicer, result.printerModel].filter(Boolean).join(' · ')),
      result.isSliced
        ? h('p', { class: 'ok' }, 'Archivo laminado: trae el tiempo y el material de cada placa.')
        : h('p', { class: 'muted' }, 'Archivo sin laminar: trae las placas, las piezas y los filamentos elegidos, pero no el tiempo ni los gramos. Los rellenas tú en el cálculo (o lamina el proyecto y vuelve a importarlo).'),
      list,
      h('div', { class: 'sheet-actions' }, h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancelar'), createBtn)
    )
  );
  lock.busy = true;
  document.body.append(overlay);
}
