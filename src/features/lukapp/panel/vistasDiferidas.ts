/**
 * Las vistas que se descargan cuando hacen falta. Viven juntas para que cada
 * `lazy` exista una sola vez: si dos archivos crearan su propio `lazy` del mismo
 * módulo, React los trataría como componentes distintos.
 */
import { lazy } from 'react';

export const LoginPanel = lazy(() => import('../components/LoginPanel').then(({ LoginPanel }) => ({ default: LoginPanel })));
export const DineroView = lazy(() => import('../components/DineroView').then(({ DineroView }) => ({ default: DineroView })));

/* Estas vistas no forman parte del Dashboard inicial. Se descargan al abrir
   análisis, gráficas, captura o reportes, y Tesseract mantiene además su propio
   import dinámico dentro de useImageOCR. */
export const AnalistaView = lazy(() =>
  import('../components/AnalistaView').then(({ AnalistaView }) => ({ default: AnalistaView })),
);
export const BandejaRevision = lazy(() =>
  import('../components/BandejaRevision').then(({ BandejaRevision }) => ({ default: BandejaRevision })),
);
export const AsesorView = lazy(() =>
  import('../components/AsesorView').then(({ AsesorView }) => ({ default: AsesorView })),
);
export const Captura = lazy(() =>
  import('../components/Captura').then(({ Captura }) => ({ default: Captura })),
);
export const MesView = lazy(() =>
  import('../components/MesView').then(({ MesView }) => ({ default: MesView })),
);
export const MultiCapturaModal = lazy(() =>
  import('../components/MultiCapturaModal').then(({ MultiCapturaModal }) => ({ default: MultiCapturaModal })),
);
/* La confirmación de un comando por voz y la bienvenida solo aparecen en
   momentos puntuales; la mayoría de aperturas no las necesita. */
export const ConfirmarComandoVoz = lazy(() =>
  import('../components/ConfirmarComandoVoz').then(({ ConfirmarComandoVoz }) => ({ default: ConfirmarComandoVoz })),
);
export const Onboarding = lazy(() =>
  import('../components/Onboarding').then(({ Onboarding }) => ({ default: Onboarding })),
);
export const ReporteFinancieroModal = lazy(() =>
  import('../components/ReporteFinancieroModal').then(({ ReporteFinancieroModal }) => ({ default: ReporteFinancieroModal })),
);
/** Mismas rutas que los `lazy` de las pestañas, para que compartan el módulo ya descargado. */
export const PRECARGA_PESTANAS: Array<() => Promise<unknown>> = [
  () => import('../components/DineroView'),
  () => import('../components/MesView'),
  () => import('../components/AsesorView'),
  () => import('../components/CalendarioFinancieroView'),
  () => import('../components/AjustesView'),
];
export const BeneficiosPremium = lazy(() =>
  import('../components/BeneficiosPremium').then(({ BeneficiosPremium }) => ({ default: BeneficiosPremium })),
);
export const RegaloPremium = lazy(() =>
  import('../components/RegaloPremium').then(({ RegaloPremium }) => ({ default: RegaloPremium })),
);

export const InvitacionPremium = lazy(() =>
  import('../components/InvitacionPremium').then(({ InvitacionPremium }) => ({ default: InvitacionPremium })),
);

export const ContactosView = lazy(() => import('../components/ContactosView').then((modulo) => ({ default: modulo.ContactosView })));

export const BuscadorMovimientos = lazy(() => import('../components/BuscadorMovimientos').then((modulo) => ({ default: modulo.BuscadorMovimientos })));

export const PanelAtajos = lazy(() => import('../components/PanelAtajos').then((modulo) => ({ default: modulo.PanelAtajos })));

export const PanelWhatsapp = lazy(() => import('../components/PanelWhatsapp').then((modulo) => ({ default: modulo.PanelWhatsapp })));

export const FuncionesSolicitadasView = lazy(() => import('../components/FuncionesSolicitadasView').then((modulo) => ({ default: modulo.FuncionesSolicitadasView })));

export const CuentaView = lazy(() => import('../components/CuentaView').then((modulo) => ({ default: modulo.CuentaView })));

export const PanelGmf = lazy(() => import('../components/PanelGmf').then((modulo) => ({ default: modulo.PanelGmf })));

export const PanelRespaldo = lazy(() => import('../components/PanelRespaldo').then((modulo) => ({ default: modulo.PanelRespaldo })));

export const PresupuestosView = lazy(() => import('../components/PresupuestosView').then((modulo) => ({ default: modulo.PresupuestosView })));

export const PanelPeriodo = lazy(() => import('../components/PanelPeriodo').then((modulo) => ({ default: modulo.PanelPeriodo })));

export const RecurrentesView = lazy(() => import('../components/RecurrentesView').then((modulo) => ({ default: modulo.RecurrentesView })));

export const DivisionCuentasModal = lazy(() => import('../components/DivisionCuentasModal').then((modulo) => ({ default: modulo.DivisionCuentasModal })));

export const EspaciosCompartidosView = lazy(() => import('../components/EspaciosCompartidosView').then((modulo) => ({ default: modulo.EspaciosCompartidosView })));

export const CategoriasEditor = lazy(() => import('../components/CategoriasEditor').then((modulo) => ({ default: modulo.CategoriasEditor })));

export const AnalisisMovimiento = lazy(() => import('../components/AnalisisMovimiento').then((modulo) => ({ default: modulo.AnalisisMovimiento })));

export const CajitasView = lazy(() => import('../components/CajitasView').then((modulo) => ({ default: modulo.CajitasView })));

export const DeudasView = lazy(() => import('../components/DeudasView').then((modulo) => ({ default: modulo.DeudasView })));

export const MetasView = lazy(() => import('../components/MetasView').then((modulo) => ({ default: modulo.MetasView })));

export const DetalleCajita = lazy(() => import('../components/DetalleCajita').then((modulo) => ({ default: modulo.DetalleCajita })));

export const AjustesView = lazy(() => import('../components/AjustesView').then((modulo) => ({ default: modulo.AjustesView })));

export const PasswordRecoveryView = lazy(() => import('../components/PasswordRecoveryView').then((modulo) => ({ default: modulo.PasswordRecoveryView })));

export const VaquitasModal = lazy(() => import('../components/VaquitasModal').then((modulo) => ({ default: modulo.VaquitasModal })));

export const CalendarioFinancieroView = lazy(() => import('../components/CalendarioFinancieroView').then((modulo) => ({ default: modulo.CalendarioFinancieroView })));

export const GuiaApp = lazy(() => import('../components/guia/GuiaApp').then((modulo) => ({ default: modulo.GuiaApp })));
