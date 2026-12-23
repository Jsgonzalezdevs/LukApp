import { PANELES_AJUSTES, type PanelAjustes } from '../sections';

/**
 * El número público del bot, en formato internacional y solo dígitos
 * («573001234567»). Vacío, el bot todavía no existe para esta instalación y la
 * app no lo ofrece en ningún menú.
 */
export const numeroBotWhatsapp = (): string =>
  ((import.meta.env.VITE_WHATSAPP_NUMERO as string | undefined) ?? '').replace(/\D/g, '');

/** Abre el chat con el mensaje de conexión ya escrito: solo falta enviarlo. */
export const enlaceConectarWhatsapp = (numero: string, codigo: string): string =>
  `https://wa.me/${numero}?text=${encodeURIComponent(`Conectar LukApp ${codigo}`)}`;

export const enlaceChatWhatsapp = (numero: string): string => `https://wa.me/${numero}`;

/** Lo que se ofrece en menús y buscador: sin número, WhatsApp no aparece. */
export const panelesVisibles = (): (typeof PANELES_AJUSTES)[number][] =>
  PANELES_AJUSTES.filter((panel) => panelVisible(panel.id));

export const panelVisible = (id: PanelAjustes): boolean => id !== 'whatsapp' || numeroBotWhatsapp() !== '';
