# Pruebas de Mi3D

Todo usa datos inventados: nunca toca la base de datos de verdad. Hace falta Python con Playwright y Chrome.

```bash
npm ci && npm run build
npx vite preview --port 8131 --host 127.0.0.1 &   # la web compilada
cd pruebas
python3 sync.py                 # 11 situaciones con dos dispositivos a la vez
bash demo.sh                    # versión con datos inventados (puerto 8140)
python3 pantallas.py            # todas las pantallas: contraste, anchos, barra, borrar y deshacer
GENERADOR=/ruta/generador CDN=/ruta/paquetes python3 generador.py   # el generador real dentro de Mi3D (ver su cabecera)
python3 giro.py                 # publica un catálogo de prueba con 3D y lo abre como un cliente (después de generador.py)
bash ../scripts/probar-restauracion.sh  # lo usa la copia semanal; mira su cabecera
```

En `sync.py` y `pantallas.py` todo debe salir con ✓ y «nada». El único aviso de contraste que se puede
ignorar es `INPUT|` (los selectores de color, que no llevan texto).
