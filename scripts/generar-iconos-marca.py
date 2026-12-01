#!/usr/bin/env python3
"""Deriva todos los iconos de LukApp desde el logo oficial.

Las fuentes viven en public/brand/ (copiadas del disco de la marca), así que
esto se puede volver a correr sin tener el disco externo conectado:

    python3 scripts/generar-iconos-marca.py

iOS solo acepta PNG en apple-touch-icon y rellena de negro cualquier
transparencia, por eso los iconos se dibujan opacos sobre el morado de marca.
Se dejan cuadrados a propósito: iOS aplica su propia máscara redondeada y
pre-redondearlos deja un doble borde visible.
"""

from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
MARCA = RAIZ / 'public' / 'brand'
SALIDA = RAIZ / 'public'

# El morado del logo oficial con fondo (LogoApp.png).
FONDO = (42, 1, 65, 255)


def recortado(ruta: Path) -> Image.Image:
    """La imagen sin el aire transparente que trae alrededor."""
    im = Image.open(ruta).convert('RGBA')
    caja = im.split()[3].getbbox()
    return im.crop(caja) if caja else im


def icono(iso: Image.Image, lado: int, ocupacion: float) -> Image.Image:
    """Isotipo centrado sobre el morado, ocupando `ocupacion` del lado."""
    lienzo = Image.new('RGBA', (lado, lado), FONDO)
    alto = round(lado * ocupacion)
    ancho = round(iso.width * alto / iso.height)
    lienzo.alpha_composite(
        iso.resize((ancho, alto), Image.LANCZOS),
        ((lado - ancho) // 2, (lado - alto) // 2),
    )
    return lienzo


def main() -> None:
    iso = recortado(MARCA / 'lukapp-isotipo.png')

    # Iconos normales: el isotipo respira como en el logo oficial.
    for lado in (32, 180, 192, 512):
        icono(iso, lado, 0.62).save(SALIDA / f'lukapp-icon-{lado}.png')

    # Maskable: Android recorta hasta un círculo, así que el arte se encoge
    # para caber entero en la zona segura (el 80% central).
    icono(iso, 512, 0.46).save(SALIDA / 'lukapp-icon-maskable-512.png')

    # Open Graph: 1200x630 apaisado, isotipo centrado sobre el morado.
    og = Image.new('RGBA', (1200, 630), FONDO)
    alto = 380
    marca = iso.resize((round(iso.width * alto / iso.height), alto), Image.LANCZOS)
    og.alpha_composite(marca, ((1200 - marca.width) // 2, (630 - alto) // 2))
    og.convert('RGB').save(SALIDA / 'lukapp-og.png')

    # Isotipo transparente en tamaño de interfaz: el original son 2040px y
    # 120 KB para pintarse a 20px en una cabecera.
    alto = 256
    iso.resize((round(iso.width * alto / iso.height), alto), Image.LANCZOS).save(
        SALIDA / 'lukapp-isotipo.png'
    )

    # Logotipo horizontal ("Luk"), tal cual viene de marca.
    recortado(MARCA / 'lukapp-wordmark.png').save(SALIDA / 'lukapp-wordmark.png')

    print('Iconos generados en', SALIDA)


if __name__ == '__main__':
    main()
