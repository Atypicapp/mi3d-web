#!/usr/bin/env bash
# Comprueba que la copia de seguridad se puede restaurar: la descifra, crea una base de
# datos vacía de prueba con las migraciones, carga los datos y mira que estén los archivos.
# Uso: SUPABASE_DB_PASSWORD=… PRUEBA_URL=postgres://… scripts/probar-restauracion.sh copia.tar.gz.gpg
# El registro es público: solo se escriben números.
set -euo pipefail
COPIA=$(realpath "$1")
RAIZ=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
sql() { psql "$PRUEBA_URL" -X -q -A -t -v ON_ERROR_STOP=1 "$@" 2> "$TMP/error" || { echo "::error::La copia NO se ha podido restaurar (fallo al cargar $PASO)."; exit 1; }; }

gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$COPIA" 3<<<"$SUPABASE_DB_PASSWORD" 2> /dev/null | tar xz -C "$TMP" \
  || { echo "::error::La copia no se puede descifrar."; exit 1; }
PASO="la base mínima"; sql -f "$RAIZ/scripts/prueba/base-minima.sql"
PASO="las migraciones"; for f in "$RAIZ"/supabase/migrations/*.sql; do sql -f "$f" > /dev/null; done
PASO="los datos"; sql -f "$TMP/copia/datos.sql" > /dev/null
PASO="el recuento"
DOCS=$(sql -c "select count(*) from public.docs")
[ "$DOCS" -gt 0 ] || { echo "::error::La copia restaurada no tiene ningún documento."; exit 1; }
echo "Restauración comprobada: $DOCS documentos."

if [ -d "$TMP/copia/archivos" ]; then
  sql -c "select distinct substr(m[1], 7) from public.docs, regexp_matches(data::text, '\"(@file:[^\"]+)\"', 'g') m where not deleted" | sort > "$TMP/usados"
  (cd "$TMP/copia/archivos" && find . -type f | sed 's#^\./##' | sort) > "$TMP/copiados"
  FALTAN=$(comm -23 "$TMP/usados" "$TMP/copiados" | wc -l)
  echo "Archivos usados: $(wc -l < "$TMP/usados") · en la copia: $(wc -l < "$TMP/copiados") · faltan: $FALTAN"
  [ "$FALTAN" -eq 0 ] || echo "::warning::Hay $FALTAN archivos que usa Mi3D y no están en la copia."
fi
