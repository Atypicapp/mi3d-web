# Compila la web con datos inventados (demo.js) en pruebas/demo y la sirve en http://127.0.0.1:8140
# La carpeta pruebas/demo sirve también para publicar una versión de prueba privada.
set -e
cd "$(dirname "$0")"; O=$PWD/demo; rm -rf "$O"; cd ..
npx vite build --base ./ --outDir "$O" --logLevel error
cd "$O"; rm -f sw.js workbox-*.js manifest.webmanifest registerSW.js; cp ../demo.js .
python3 - <<'P'
import re
s=open('index.html').read()
s=re.sub(r'<link rel="manifest"[^>]*>','',s)
s=s.replace('<meta charset="UTF-8" />','<meta charset="UTF-8" />\n    <script src="./demo.js"></script>',1)
assert 'demo.js' in s
open('index.html','w').write(s)
P
curl -s -o /dev/null http://127.0.0.1:8140/ || (setsid python3 -m http.server 8140 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1
