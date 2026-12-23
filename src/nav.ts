// Estructura de navegación compartida: menú lateral (escritorio) y pantalla «Más».
export interface NavLink {
  href: string;
  icon: string;
  title: string;
  sub: string;
  /** Si es false, no aparece en el menú lateral (ya está en otra parte). */
  side?: boolean;
}

export const MORE_GROUPS: { title: string; links: NavLink[] }[] = [
  {
    title: 'Producción',
    links: [
      { href: '#/mas/generador', icon: 'generador', title: 'Generador', sub: 'Crear modelos y guardarlos en los pedidos' },
      { href: '#/mas/cola', icon: 'cola', title: 'Cola de impresión', sub: 'Qué imprimir y cuándo termina' },
      { href: '#/mas/plan', icon: 'plan', title: 'Plan de impresión', sub: 'Agrupado por colores para purgar menos' },
      { href: '#/mas/paletas', icon: 'paletas', title: 'Paletas de colores', sub: 'Grupos de colores para personalizar' },
      { href: '#/mas/impresoras', icon: 'impresoras', title: 'Impresoras', sub: 'Consumo, amortización y cola' },
      { href: '#/inventario/suministros', icon: 'suministros', title: 'Ferretería y embalaje', sub: 'Imanes, tornillos, cajas…', side: false }
    ]
  },
  {
    title: 'Ventas y web',
    links: [
      { href: '#/mas/catalogos', icon: 'catalogos', title: 'Catálogos', sub: 'Páginas de pedido para tus clientes' },
      { href: '#/mas/ofertas', icon: 'ofertas', title: 'Ofertas', sub: 'Black Friday, rebajas, Navidad…' },
      { href: '#/mas/web', icon: 'web', title: 'Web y publicación', sub: 'Dónde se publican los catálogos' },
      { href: '#/mas/publicaciones', icon: 'publicaciones', title: 'Publicaciones', sub: 'Instagram y TikTok con calendario' },
      { href: '#/mas/clientes', icon: 'clientes', title: 'Clientes', sub: 'Contactos y seguimiento' },
      { href: '#/mas/mensajes', icon: 'mensajes', title: 'Mensajes rápidos', sub: 'Plantillas para WhatsApp e Instagram' }
    ]
  },
  {
    title: 'Finanzas',
    links: [
      { href: '#/mas/resumen', icon: 'resumen', title: 'Resumen y estadísticas', sub: 'Ventas, beneficio, IVA y CSV' },
      { href: '#/mas/cobros', icon: 'cobros', title: 'Cobros', sub: 'Señales y pagos pendientes' },
      { href: '#/mas/gastos', icon: 'gastos', title: 'Gastos', sub: 'Fijos y puntuales' }
    ]
  },
  {
    title: 'Estudio',
    links: [
      { href: '#/mas/estudios', icon: 'estudios', title: 'Estudios', sub: 'Cambiar de estudio o crear otro' },
      { href: '#/mas/ajustes', icon: 'ajustes', title: 'Ajustes del estudio', sub: 'Apariencia, costes, precios y documentos' },
      { href: '#/mas/importar', icon: 'importar', title: 'Importar datos de I3D', sub: 'Desde la copia de la app de iPhone' }
    ]
  }
];
