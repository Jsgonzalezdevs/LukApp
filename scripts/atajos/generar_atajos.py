#!/usr/bin/env python3
"""
Genera los Atajos de iPhone de LukApp desde código.

Por qué existe: los atajos hechos a mano en el editor se rompían sin que nadie
lo notara (uno apuntaba a un servidor que no existe, otro se quedó con
`solo_prueba` encendido y nunca guardaba, ninguno enseñaba la respuesta). Aquí
cada atajo es una lista de acciones revisable en un diff, y todos comparten lo
importante: la dirección de la API, la llave en `x-api-key` y una notificación
final con el `mensaje` que devuelve LukApp.

Uso (en un Mac con sesión de iCloud):

    python3 scripts/atajos/generar_atajos.py            # genera y firma en public/atajos/
    python3 scripts/atajos/generar_atajos.py --sin-firmar
    python3 scripts/atajos/generar_atajos.py --si-vence-en 120   # solo si a la firma le quedan < 120 días

La firma de Apple dura un año. Un atajo ya instalado no caduca, pero un archivo
vencido ya no se puede añadir desde la web, así que el Mac la renueva solo:
scripts/atajos/renovar_firma.sh corre cada semana con launchd y vuelve a firmar
cuando faltan menos de 120 días (ver scripts/atajos/README.md).

La llave NUNCA va dentro del archivo: cada atajo la pide al instalarlo
(WFWorkflowImportQuestions), así los mismos archivos sirven para cualquiera.
"""
from __future__ import annotations

import argparse
import plistlib
import struct
import subprocess
import sys
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

API = 'https://focus-62nt.onrender.com/api/atajo/movimiento'
OBJ = '￼'  # el carácter que marca dónde va una variable dentro de un texto

PREGUNTA_LLAVE = (
    'Pega tu llave de LukApp (Ajustes → Atajos → Crear mi llave). '
    'Es una sola para todos tus atajos. No es la clave de tu banco.'
)

CATEGORIAS = [
    '🍔 Comida', '🥑 Mercado', '🚗 Transporte', '💡 Servicios', '🏠 Hogar', '💊 Salud',
    '💎 Entretenimiento', '👕 Ropa', '📚 Educación', '🔄 Transferencia', '🐷 Ahorro',
    '📦 Otros', '💰 Ingreso',
]
OTRA_CATEGORIA = '✍️ Otra (escribirla)'

TODAS_LAS_CLASES = [
    'WFAppContentItem', 'WFAppStoreAppContentItem', 'WFArticleContentItem', 'WFContactContentItem',
    'WFDateContentItem', 'WFEmailAddressContentItem', 'WFFolderContentItem', 'WFGenericFileContentItem',
    'WFImageContentItem', 'WFiTunesProductContentItem', 'WFLocationContentItem', 'WFDCMapsLinkContentItem',
    'WFAVAssetContentItem', 'WFPDFContentItem', 'WFPhoneNumberContentItem', 'WFRichTextContentItem',
    'WFSafariWebPageContentItem', 'WFStringContentItem', 'WFURLContentItem',
]


def nuevo_id() -> str:
    return str(uuid.uuid4()).upper()


# ---------------------------------------------------------------- variables

def salida(accion_uuid: str, nombre: str, propiedad: str | None = None, clave: str | None = None) -> dict:
    """La salida de una acción anterior, opcionalmente una propiedad o una clave de diccionario."""
    v: dict = {'OutputUUID': accion_uuid, 'Type': 'ActionOutput', 'OutputName': nombre}
    if propiedad:
        v['Aggrandizements'] = [{'Type': 'WFPropertyVariableAggrandizement', 'PropertyName': propiedad}]
    if clave:
        v['Aggrandizements'] = [{'Type': 'WFDictionaryValueVariableAggrandizement', 'DictionaryKey': clave}]
    return v


def variable(nombre: str) -> dict:
    return {'Type': 'Variable', 'VariableName': nombre}


def entrada_del_atajo() -> dict:
    return {'Type': 'ExtensionInput'}


def del_disparador(disparador: str, propiedad: str | None = None) -> dict:
    """Lo que entrega el disparador; sin `propiedad`, el objeto entero (un mensaje se vuelve su texto)."""
    v: dict = {'Type': 'TriggerOutput', 'TriggerIdentifier': disparador}
    if propiedad:
        v['Aggrandizements'] = [{'Type': 'WFPropertyVariableAggrandizement', 'PropertyName': propiedad}]
    return v


def texto(*partes: str | dict) -> dict:
    """Un texto con variables intercaladas (WFTextTokenString)."""
    cadena = ''
    adjuntos = {}
    for parte in partes:
        if isinstance(parte, str):
            cadena += parte
        else:
            adjuntos[f'{{{len(cadena)}, 1}}'] = parte
            cadena += OBJ
    valor: dict = {'string': cadena}
    if adjuntos:
        valor['attachmentsByRange'] = adjuntos
    return {'Value': valor, 'WFSerializationType': 'WFTextTokenString'}


def adjunto(v: dict) -> dict:
    return {'Value': v, 'WFSerializationType': 'WFTextTokenAttachment'}


def diccionario(campos: list[tuple[str, str | dict]]) -> dict:
    """Campos de texto para el cuerpo JSON o las cabeceras de «Obtener contenido de URL»."""
    items = []
    for clave, valor in campos:
        partes = valor if isinstance(valor, tuple) else (valor,)
        items.append({'WFItemType': 0, 'WFKey': texto(clave), 'WFValue': texto(*partes)})
    return {'Value': {'WFDictionaryFieldValueItems': items}, 'WFSerializationType': 'WFDictionaryFieldValue'}


# ------------------------------------------------------------------ atajo

class Atajo:
    def __init__(self, nombre: str, color: int, glifo: int):
        self.nombre = nombre
        self.color = color
        self.glifo = glifo
        self.acciones: list[dict] = []
        self.preguntas: list[dict] = []
        self.disparadores: list[dict] = []
        self.acepta_entrada = False

    def accion(self, identificador: str, **parametros) -> str:
        id_accion = nuevo_id()
        self.acciones.append({
            'WFWorkflowActionIdentifier': f'is.workflow.actions.{identificador}',
            'WFWorkflowActionParameters': {'UUID': id_accion, **parametros},
        })
        return id_accion

    # Acciones de uso común -------------------------------------------------
    def texto(self, *partes) -> str:
        return self.accion('gettext', WFTextActionText=texto(*partes))

    def llave(self) -> str:
        """Un texto vacío que el iPhone rellena al instalar con la respuesta a la pregunta."""
        id_accion = self.accion('gettext', WFTextActionText='')
        self.preguntas.append({
            'ParameterKey': 'WFTextActionText', 'Category': 'Parameter',
            'ActionIndex': len(self.acciones) - 1, 'Text': PREGUNTA_LLAVE, 'DefaultValue': '',
        })
        return id_accion

    def guardar_en(self, nombre: str, valor: dict) -> None:
        self.accion('setvariable', WFVariableName=nombre, WFInput=adjunto(valor))

    def preguntar(self, pregunta: str, numero: bool = False) -> str:
        parametros = {'WFAskActionPrompt': pregunta, 'WFInputType': 'Number' if numero else 'Text'}
        if numero:
            parametros.update(WFAskActionAllowsDecimalNumbers=False, WFAskActionAllowsNegativeNumbers=False)
        return self.accion('ask', **parametros)

    def elegir_categoria(self, variable_destino: str) -> None:
        """Lista de categorías de la app; «Otra» deja escribir una categoría propia."""
        lista = self.accion('list', WFItems=[
            {'WFItemType': 0, 'WFValue': texto(nombre)} for nombre in [*CATEGORIAS, OTRA_CATEGORIA]
        ])
        elegida = self.accion('choosefromlist', WFInput=adjunto(salida(lista, 'Lista')),
                              WFChooseFromListActionPrompt='🏷️ ¿En qué categoría?',
                              WFChooseFromListActionSelectMultiple=False)
        self.guardar_en(variable_destino, salida(elegida, 'Elemento seleccionado'))
        with self.si(salida(elegida, 'Elemento seleccionado'), 4, OTRA_CATEGORIA):
            escrita = self.preguntar('✍️ Escribe el nombre de la categoría (tal como está en LukApp)')
            self.guardar_en(variable_destino, salida(escrita, 'Texto proporcionado'))

    def enviar(self, llave: str, campos: list[tuple[str, str | dict | tuple]]) -> str:
        return self.accion(
            'downloadurl', WFURL=API, WFHTTPMethod='POST', WFHTTPBodyType='JSON', ShowHeaders=True,
            WFHTTPHeaders=diccionario([('x-api-key', salida(llave, 'Texto'))]),
            WFJSONValues=diccionario(campos),
        )

    def valor(self, respuesta: str, clave: str) -> str:
        return self.accion('getvalueforkey', WFInput=adjunto(salida(respuesta, 'Contenido de URL')),
                           WFDictionaryKey=clave, WFGetDictionaryValueType='Value')

    def notificar(self, mensaje: dict) -> None:
        """Enseña el `mensaje` de LukApp; si viene vacío (un aviso ignorado), no molesta."""
        with self.si(mensaje, 100):
            self.accion('notification', WFNotificationActionTitle='LukApp',
                        WFNotificationActionBody=texto(mensaje), WFNotificationActionSound=True)

    def si(self, entrada: dict, condicion: int, comparar: str | None = None):
        """Bloque «Si … Fin». 4 = es, 99 = contiene, 100 = tiene algún valor, 101 = no tiene valor."""
        atajo = self
        grupo = nuevo_id()

        class Bloque:
            def __enter__(self_inner):
                parametros = {'GroupingIdentifier': grupo, 'WFControlFlowMode': 0, 'WFCondition': condicion,
                              'WFInput': {'Type': 'Variable', 'Variable': adjunto(entrada)}}
                if comparar is not None:
                    parametros['WFConditionalActionString'] = comparar
                atajo.accion('conditional', **parametros)

            def __exit__(self_inner, *_):
                atajo.accion('conditional', GroupingIdentifier=grupo, WFControlFlowMode=2)

        return Bloque()

    # Archivo ------------------------------------------------------------------
    def plist(self) -> dict:
        return {
            'WFWorkflowName': self.nombre,
            'WFWorkflowClientVersion': '5037.109',
            'WFWorkflowMinimumClientVersion': 900,
            'WFWorkflowMinimumClientVersionString': '900',
            'WFWorkflowIcon': {'WFWorkflowIconStartColor': self.color, 'WFWorkflowIconGlyphNumber': self.glifo},
            'WFWorkflowImportQuestions': self.preguntas,
            'WFWorkflowInputContentItemClasses': TODAS_LAS_CLASES,
            'WFWorkflowOutputContentItemClasses': [],
            'WFWorkflowTypes': ['WFWorkflowTypeShowInSearch'] if not self.acepta_entrada else ['WFWorkflowTypeShowInSearch', 'ActionExtension'],
            'WFQuickActionSurfaces': [],
            'WFWorkflowHasOutputFallback': False,
            'WFWorkflowHasShortcutInputVariables': True,
            'WFWorkflowTriggers': self.disparadores,
            'WFWorkflowActions': self.acciones,
        }


# ------------------------------------------------------------------ los atajos

VERDE, AZUL, AMARILLO, MORADO = 463140863, 1440408063, -20702977, -2873601


def registro_rapido() -> Atajo:
    """Para anotar a mano en tres toques: monto, categoría y lugar."""
    a = Atajo('LukApp Anotar', VERDE, 59446)
    llave = a.llave()
    monto = a.preguntar('💸 ¿Cuánto fue?', numero=True)
    a.elegir_categoria('Categoria')
    lugar = a.preguntar('📍 ¿Dónde o en qué fue?')
    respuesta = a.enviar(llave, [
        ('origen', 'manual'),
        ('monto', salida(monto, 'Número proporcionado')),
        ('categoria', variable('Categoria')),
        ('comercio', salida(lugar, 'Texto proporcionado')),
    ])
    mensaje = a.valor(respuesta, 'mensaje')
    a.notificar(salida(mensaje, 'Valor de diccionario'))
    return a


def bancolombia() -> Atajo:
    """
    Anota el SMS de Bancolombia apenas llega.

    Trae su propio disparador de Mensaje (iOS 27): «contiene Bancolombia». No
    hace falta crear una automatización; si alguien ya la tiene con «Ejecutar
    atajo», el mensaje llega como entrada y también sirve, igual que compartir
    un mensaje a mano. Si no hay texto (lo abriste tú) o LukApp no lo entiende,
    pregunta monto, categoría y lugar.

    Privacidad: solo sale del teléfono un mensaje que diga «Bancolombia». Lo
    demás se descarta aquí mismo, aunque el disparador se configure distinto.
    """
    a = Atajo('LukApp Bancolombia', AMARILLO, 59511)
    a.acepta_entrada = True
    a.disparadores = [{
        'WFTriggerUUID': nuevo_id(), 'WFTriggerIdentifier': 'WFMessageTrigger',
        'WFTriggerSerializedParameters': {'WFMessageContains': 'Bancolombia'},
    }]
    llave = a.llave()
    a.guardar_en('SMS', salida(a.texto(entrada_del_atajo()), 'Texto'))
    a.guardar_en('Automatico', salida(a.texto('no'), 'Texto'))
    with a.si(del_disparador('WFMessageTrigger'), 100):
        a.guardar_en('SMS', salida(a.texto(del_disparador('WFMessageTrigger')), 'Texto'))
        a.guardar_en('Automatico', salida(a.texto('si'), 'Texto'))
    a.guardar_en('Estado', salida(a.texto('pedir_datos'), 'Texto'))
    with a.si(variable('SMS'), 100):
        a.guardar_en('Estado', salida(a.texto('ignorado'), 'Texto'))
    with a.si(variable('SMS'), 99, 'Bancolombia'):
        respuesta = a.enviar(llave, [
            ('origen', 'bancolombia'),
            ('automatico', variable('Automatico')),
            ('mensaje', variable('SMS')),
        ])
        a.guardar_en('Estado', salida(a.valor(respuesta, 'estado'), 'Valor de diccionario'))
        a.guardar_en('Mensaje', salida(a.valor(respuesta, 'mensaje'), 'Valor de diccionario'))
    with a.si(variable('Estado'), 4, 'pedir_datos'):
        monto = a.preguntar('💸 Bancolombia: ¿cuánto fue?', numero=True)
        a.elegir_categoria('Categoria')
        lugar = a.preguntar('📍 ¿Dónde o en qué fue?')
        manual = a.enviar(llave, [
            ('origen', 'bancolombia'),
            ('monto', salida(monto, 'Número proporcionado')),
            ('categoria', variable('Categoria')),
            ('comercio', salida(lugar, 'Texto proporcionado')),
        ])
        a.guardar_en('Mensaje', salida(a.valor(manual, 'mensaje'), 'Valor de diccionario'))
    a.notificar(variable('Mensaje'))
    return a


def nequi() -> Atajo:
    """Con el disparador de notificaciones de Nequi (iOS 27): cada aviso confirmado entra solo."""
    a = Atajo('LukApp Nequi', MORADO, 61440)
    a.disparadores = [{
        'WFTriggerUUID': nuevo_id(), 'WFTriggerIdentifier': 'WFNotificationTrigger',
        'WFTriggerSerializedParameters': {'SelectedApps': {
            'BundleIdentifier': 'co.nequi.app', 'Name': 'Nequi Colombia', 'TeamIdentifier': '3ZQ2M722NM'}},
    }]
    llave = a.llave()
    aviso = a.accion('detect.text', WFInput=adjunto(del_disparador('WFNotificationTrigger', 'Body')))
    ahora = a.accion('date')
    clave = a.accion('format.date', WFDateFormatStyle='ISO 8601', WFISO8601IncludeTime=True,
                     WFDate=texto(salida(ahora, 'Fecha')))
    respuesta = a.enviar(llave, [
        ('origen', 'nequi'),
        ('notificacion', salida(aviso, 'Texto')),
        ('idempotency_key', salida(clave, 'Fecha con formato')),
    ])
    a.notificar(salida(a.valor(respuesta, 'mensaje'), 'Valor de diccionario'))
    return a


def apple_pay() -> Atajo:
    """Con el disparador de Wallet: cada pago con Apple Pay entra con su comercio y monto."""
    a = Atajo('LukApp Apple Pay', AZUL, 61440)
    a.disparadores = [{
        'WFTriggerUUID': nuevo_id(), 'WFTriggerIdentifier': 'WFWalletTransactionTrigger',
        'WFTriggerSerializedParameters': {},
    }]
    llave = a.llave()
    respuesta = a.enviar(llave, [
        ('origen', 'apple_pay'),
        ('monto', del_disparador('WFWalletTransactionTrigger', 'Amount')),
        ('comercio', del_disparador('WFWalletTransactionTrigger', 'Merchant')),
    ])
    a.notificar(salida(a.valor(respuesta, 'mensaje'), 'Valor de diccionario'))
    return a


# El iPhone nombra el atajo importado como el archivo: por eso el archivo
# lleva el nombre visible y no un slug.
ATAJOS = [registro_rapido, bancolombia, nequi, apple_pay]


def vence(archivo: Path) -> datetime | None:
    """Cuándo vence el certificado con que Apple firmó el archivo (None si no se puede leer)."""
    try:
        datos = archivo.read_bytes()
        if datos[:4] != b'AEA1':
            return None
        largo = struct.unpack('<I', datos[8:12])[0]
        cadena = plistlib.loads(datos[12:12 + largo]).get('SigningCertificateChain') or []
        if not cadena:
            return None
        fin = subprocess.run(['openssl', 'x509', '-inform', 'DER', '-noout', '-enddate'],
                             input=cadena[0], capture_output=True, check=True).stdout.decode()
        fecha = ' '.join(fin.strip().split('=', 1)[1].split())  # «Dec 22 18:17:18 2027 GMT»
        return datetime.strptime(fecha, '%b %d %H:%M:%S %Y %Z').replace(tzinfo=timezone.utc)
    except (OSError, ValueError, KeyError, struct.error, plistlib.InvalidFileException, subprocess.CalledProcessError):
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--salida', default=str(Path(__file__).resolve().parents[2] / 'public' / 'atajos'))
    parser.add_argument('--sin-firmar', action='store_true', help='deja solo los plist, sin pasar por `shortcuts sign`')
    parser.add_argument('--modo', default='anyone', choices=['anyone', 'people-who-know-me'])
    parser.add_argument('--si-vence-en', type=int, metavar='DIAS',
                        help='no hace nada si todas las firmas siguen vigentes al menos DIAS días más')
    args = parser.parse_args()

    destino = Path(args.salida)
    destino.mkdir(parents=True, exist_ok=True)
    if args.si_vence_en is not None:
        limite = datetime.now(timezone.utc) + timedelta(days=args.si_vence_en)
        fechas = [vence(destino / f'{construir().nombre}.shortcut') for construir in ATAJOS]
        if all(f is not None and f > limite for f in fechas):
            print(f'vigente: la primera firma vence el {min(fechas):%Y-%m-%d}')  # type: ignore[type-var]
            return 0
    # Sin firmar el iPhone no los importa: van a una carpeta temporal y a la
    # web solo llegan los firmados.
    crudos = destino if args.sin_firmar else Path(tempfile.mkdtemp(prefix='atajos-lukapp-'))
    for construir in ATAJOS:
        atajo = construir()
        archivo = atajo.nombre
        crudo = crudos / f'{archivo}.shortcut'
        with crudo.open('wb') as f:
            plistlib.dump(atajo.plist(), f, fmt=plistlib.FMT_BINARY)
        if args.sin_firmar:
            print(f'· {crudo}')
            continue
        firmado = destino / f'{archivo}.shortcut'
        subprocess.run(['shortcuts', 'sign', '--mode', args.modo, '--input', str(crudo), '--output', str(firmado)],
                       check=True, capture_output=True)
        print(f'✓ {firmado}  ({atajo.nombre}, {len(atajo.acciones)} acciones)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
