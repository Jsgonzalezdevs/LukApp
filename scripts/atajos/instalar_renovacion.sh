#!/bin/zsh
# Instala (o reinstala) en este Mac la tarea semanal que renueva la firma de
# los atajos. Idempotente: correrlo otra vez solo actualiza el script.
#
#   zsh scripts/atajos/instalar_renovacion.sh
#
# Para quitarla:
#   launchctl bootout gui/$(id -u)/app.lukapp.renovar-firma-atajos
#   rm ~/Library/LaunchAgents/app.lukapp.renovar-firma-atajos.plist
set -eu
ETIQUETA=app.lukapp.renovar-firma-atajos
BASE="$HOME/Library/Application Support/LukApp/renovar-firma"
LOGS="$HOME/Library/Logs/LukApp"
PLIST="$HOME/Library/LaunchAgents/$ETIQUETA.plist"

mkdir -p "$BASE" "$LOGS" "$HOME/Library/LaunchAgents"
install -m 755 "${0:A:h}/renovar_firma.sh" "$BASE/renovar_firma.sh"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$ETIQUETA</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>$BASE/renovar_firma.sh</string>
  </array>
  <!-- Cada lunes a las 10:30. Si el Mac estaba dormido, corre al despertar. -->
  <key>StartCalendarInterval</key>
  <dict>
    <key>Weekday</key><integer>1</integer>
    <key>Hour</key><integer>10</integer>
    <key>Minute</key><integer>30</integer>
  </dict>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$LOGS/renovar-firma.log</string>
  <key>StandardErrorPath</key><string>$LOGS/renovar-firma.log</string>
</dict>
</plist>
PLIST
plutil -lint "$PLIST" >/dev/null

launchctl bootout "gui/$(id -u)/$ETIQUETA" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
print "Tarea $ETIQUETA instalada. Registro: $LOGS/renovar-firma.log"
