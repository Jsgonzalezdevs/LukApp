# Atajos del iPhone

Los atajos que se descargan en **Ajustes → Atajos** se generan desde código y Apple los firma.
Nadie los edita a mano en la app Atajos.

| Archivo | Qué hace | Disparador incluido |
| --- | --- | --- |
| `LukApp Bancolombia` | Lee el SMS de Bancolombia y lo anota. | Mensaje que contiene «Bancolombia» |
| `LukApp Nequi` | Anota los avisos de pagos y la plata recibida. | Notificación de Nequi Colombia |
| `LukApp Apple Pay` | Anota cada pago con su comercio y su monto. | Transacción de Wallet |
| `LukApp Anotar` | Pregunta monto, categoría y lugar. | — (se abre a mano) |

## Generar y firmar

Hace falta un Mac con la sesión de iCloud abierta:

```bash
python3 scripts/atajos/generar_atajos.py
```

El comando deja los archivos firmados en `public/atajos/`. Para revisar el plist sin firmarlo, usa `--sin-firmar --salida /tmp/x`.

La llave nunca va dentro del archivo: cada atajo la pide al instalarlo.

## La firma no vence

Apple firma cada archivo por un año. Un atajo ya instalado no caduca, pero un archivo vencido ya no se puede añadir desde la web.

Para evitarlo hay una tarea de launchd en el Mac, `app.lukapp.renovar-firma-atajos`, que corre cada lunes `renovar_firma.sh`:

- Si a la firma le quedan 120 días o más, no hace nada.
- Si le quedan menos, vuelve a firmar, hace commit y lo sube a `android-nativo`.
- Además mueve `main`, pero solo si estaba igual que `android-nativo`, para no publicar nada pendiente.

Trabaja en un clon propio (`~/Library/Application Support/LukApp/renovar-firma`). Si falla, avisa con una notificación del Mac. El registro queda en `~/Library/Logs/LukApp/renovar-firma.log`.

```bash
zsh scripts/atajos/instalar_renovacion.sh                                        # instalar o actualizar
zsh "$HOME/Library/Application Support/LukApp/renovar-firma/renovar_firma.sh" --probar   # probar firma y push
```

Después de una renovación, `git pull` antes de publicar desde otro clon. La tarea ya pone al día `~/Documents/LukApp-repo` si está limpio.

## Evitar el doble registro

Pagar con Apple Pay una tarjeta de Bancolombia o de Nequi avisa dos veces: por Wallet y por el SMS o la notificación del banco. El servidor (`buscarGemelo` en `server_lib/atajos.ts`) junta los dos si llegan en menos de 10 minutos con el mismo monto. Dos compras iguales por el mismo camino siguen siendo dos gastos.
