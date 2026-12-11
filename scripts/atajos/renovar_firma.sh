#!/bin/zsh
# Renueva la firma de los atajos públicos de LukApp antes de que venza.
#
# Apple firma cada .shortcut por un año. Un atajo ya instalado no caduca, pero
# un archivo vencido ya no se puede añadir desde la web. launchd corre este
# script cada semana (app.lukapp.renovar-firma-atajos, ver instalar_renovacion.sh)
# y solo vuelve a firmar cuando a la firma le quedan menos de DIAS días: en la
# práctica, un commit al año.
#
# Trabaja en un clon propio para no tocar nada que tengas a medio hacer.
#
#   renovar_firma.sh            # lo normal: renueva si hace falta y publica
#   renovar_firma.sh --probar   # firma en una carpeta temporal y prueba el push, sin publicar
set -u
export PATH=/usr/bin:/bin:/usr/sbin:/sbin

DIAS=${DIAS:-120}
BASE="$HOME/Library/Application Support/LukApp/renovar-firma"
CLON="$BASE/LukApp"
REMOTO=https://github.com/Jsgonzalezdevs/LukApp.git
RAMA=android-nativo
# Fuera de ~/Documents a propósito: iCloud sincroniza esa carpeta y duplicaba
# archivos del repo («… 2.ts») que rompían la compilación.
TRABAJO="$HOME/Developer/LukApp"
COPIA="$HOME/Documents/LukApp/LukApp"

log() { print -r -- "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
fallar() {
  log "ERROR: $*"
  osascript -e "display notification \"$*\" with title \"LukApp · firma de atajos\"" >/dev/null 2>&1
  exit 1
}

mkdir -p "$BASE"
if [[ ! -d "$CLON/.git" ]]; then
  git clone -q --depth 1 --branch "$RAMA" "$REMOTO" "$CLON" || fallar "No se pudo clonar el repositorio de LukApp"
fi
cd "$CLON" || fallar "No existe $CLON"
git fetch -q --depth 1 origin "$RAMA" || fallar "Sin conexión con GitHub para renovar la firma"
git reset -q --hard FETCH_HEAD
git clean -qfd public/atajos
PREVIO=$(git rev-parse HEAD)

if [[ "${1:-}" == "--probar" ]]; then
  PRUEBA=$(mktemp -d)
  python3 -I scripts/atajos/generar_atajos.py --salida "$PRUEBA" || fallar "Apple no firmó los atajos (¿sesión de iCloud abierta?)"
  rm -rf "$PRUEBA"
  git push -q --dry-run origin "HEAD:$RAMA" || fallar "GitHub no acepta el push desde la tarea de renovación"
  log "prueba correcta: firma y push funcionan"
  exit 0
fi

python3 -I scripts/atajos/generar_atajos.py --si-vence-en "$DIAS" || fallar "Apple no firmó los atajos (¿sesión de iCloud abierta?)"
if git diff --quiet -- public/atajos; then
  log "firma vigente, nada que hacer"
  exit 0
fi

git add public/atajos
git commit -q -m "chore: renovar la firma de los atajos del iPhone" || fallar "No se pudo hacer commit de la firma nueva"
git push -q origin "HEAD:$RAMA" || fallar "No se pudo subir la firma nueva a $RAMA"
# main publica la web. Solo se mueve si estaba igual que $RAMA: así nunca sale
# a producción algo que no se había publicado.
if [[ "$(git ls-remote origin refs/heads/main | cut -f1)" == "$PREVIO" ]]; then
  git push -q origin "HEAD:main" || fallar "La firma nueva está en $RAMA pero no llegó a main"
  log "firma renovada y publicada en main"
else
  fallar "La firma nueva está en $RAMA; main iba distinto y hay que publicarla a mano"
fi

# Al día el clon de trabajo (si está limpio) y la copia, para que el próximo
# push no choque con este commit.
if [[ -d "$TRABAJO/.git" && "$(git -C "$TRABAJO" branch --show-current)" == "$RAMA" ]] \
   && git -C "$TRABAJO" diff --quiet && git -C "$TRABAJO" diff --cached --quiet; then
  git -C "$TRABAJO" pull -q --ff-only origin "$RAMA" && log "clon de trabajo al día"
fi
[[ -d "$COPIA/public/atajos" ]] && cp public/atajos/*.shortcut "$COPIA/public/atajos/"
exit 0
