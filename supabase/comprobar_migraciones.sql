-- ¿Qué migraciones faltan en esta base?
--
-- Supabase no guarda cuáles se corrieron, porque se aplican a mano en el SQL
-- Editor. Así que esto mira lo que cada migración deja hecho (una tabla, una
-- columna, una función o un permiso) y devuelve solo las que no se ven.
-- Pégala entera en el SQL Editor y dale Run: solo lee, no cambia nada.
--
--   0 filas  → están todas.
--   N filas  → corre esas migraciones en orden, una por consulta.
--
-- Al añadir una migración, añade su fila aquí. Una prueba
-- (src/features/lukapp/comprobarMigraciones.test.ts) falla si alguna falta.
--
-- Sin fila propia, a propósito, porque una posterior las deja sin efecto:
--   20261021153000_modo_negocio y 20261021160000_persistencia_documentos_negocio
--     → 20261023125520_eliminar_modulo_tu_trabajo borra la tabla y reescribe la función.
--   20261029213829_limitar_administradores_a_dos
--     → 20261106120000_permitir_mas_superadmins quita ese límite.
--   20261110120000_cerrar_escalada_rol_personalizado
--     → 20261210120000_cerrar_permisos_perfiles_y_mantenimiento quita esa política.
--   0017_visitas_hoy_en_vivo_fix
--     → deja la vista igual que 0016_vista_visitas_diarias; no hay cómo distinguirlas.

with comprobacion(migracion, aplicada) as (values
  ('0001_finanzas', to_regclass('public.transacciones') is not null),
  ('0002_perfiles_y_roles', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'es_admin')),
  ('0003_tasa_cajitas', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cajitas' and column_name = 'tasa_ea_pct')),
  ('0004_tipo_cajitas', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cajitas' and column_name = 'tipo')),
  ('0005_deudas_y_tarjetas', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cajita_movimientos' and column_name = 'categoria')),
  ('0006_movimientos_por_cuenta', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transacciones' and column_name = 'cuenta_id')),
  ('0007_categorias_propias', to_regclass('public.categorias') is not null),
  ('0008_contactos', to_regclass('public.contactos') is not null),
  ('0009_presupuestos', to_regclass('public.presupuestos') is not null),
  ('0010_recurrentes', to_regclass('public.recurrentes') is not null),
  ('0011_apodos', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'contactos' and column_name = 'apodos')),
  ('0012_visitas', to_regclass('public.visitas') is not null),
  ('0013_telemetria_ia', to_regclass('public.telemetria_ia') is not null),
  ('0014_retencion_telemetria_ia', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'purgar_telemetria_ia')),
  ('0015_roles_personalizados', to_regclass('public.permisos_por_rol') is not null),
  ('0016_vista_visitas_diarias', to_regclass('public.visitas_por_dia') is not null),
  ('0017_registro_publico', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'usuario_disponible')
                            and not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'correo_de_usuario')),
  ('0018_llaves_atajo', to_regclass('public.llaves_atajo') is not null),
  ('0019_funciones_solicitadas', to_regclass('public.funciones_solicitadas_votos') is not null),
  ('0020_espacios_compartidos_reales', to_regclass('public.espacios_compartidos') is not null),
  ('0021_memoria_asesor_ia', to_regclass('public.ia_memoria_usuario') is not null),
  ('20260828121945_clase_cuenta', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cajitas' and column_name = 'clase_cuenta')),
  ('20260830183300_permitir_transferencias_en_historial', exists (select 1 from pg_constraint where conname = 'transacciones_kind_check' and pg_get_constraintdef(oid) ilike '%transferencia%')),
  ('20260830190000_cuotas_tarjetas', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transacciones' and column_name = 'cuotas_total')),
  ('20260905090000_configuracion_tarjetas', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cajitas' and column_name = 'limite_credito_cop')),
  ('20260906183502_reparar_cajitas_configuracion', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cajitas' and column_name = 'pago_minimo_cop')
                                                  and exists (select 1 from pg_constraint where conname = 'cajitas_tipo_check')),
  ('20260913222105_registrar_ultimo_acceso_app', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'perfiles' and column_name = 'ultimo_acceso_app_at')),
  ('20260913234619_enriquecer_atribucion_marketing', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'visitas' and column_name = 'utm_source')),
  ('20260914000042_analitica_respetuosa_detallada', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'visitas' and column_name = 'idioma')),
  ('20260923140241_aprobaciones_superadmin', to_regclass('public.solicitudes_superadmin') is not null),
  ('20260923151315_freemium_suscripciones_y_cupos', to_regclass('public.suscripciones') is not null),
  ('20260923161824_wompi_checkout_y_webhooks', to_regclass('public.intentos_pago_wompi') is not null),
  ('20260923165918_administrar_premium_superadmin', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'administrar_premium_superadmin')),
  ('20260923170756_corregir_auditoria_premium_superadmin', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'administrar_premium_superadmin')
                                                          and not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'administrar_premium_superadmin' and prosrc ilike '%referencia_externa%')),
  ('20260924002440_catalogo_beneficios_premium', to_regclass('public.beneficios_plan') is not null),
  ('20260924193346_telemetria_ia_cuota_real', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'telemetria_ia' and column_name = 'limite_tokens_minuto')),
  ('20260924195940_reparar_acceso_cajitas', exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cajitas' and policyname = 'cajitas_propias')),
  ('20260925170000_suscripciones_push', to_regclass('public.suscripciones_push') is not null),
  ('20260925223000_documentos_legales', to_regclass('public.documentos_legales') is not null),
  ('20260926220000_registro_auditoria_persistente', to_regclass('public.registro_auditoria') is not null),
  ('20261020163602_guardado_financiero_atomico', to_regclass('public.operaciones_financieras') is not null),
  ('20261021034845_transacciones_afecta_saldo_historico', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transacciones' and column_name = 'afecta_saldo')),
  ('20261021122018_bandeja_revisiones_dudosas', to_regclass('public.revisiones_dudosas') is not null),
  ('20261021133216_activos_inversiones_multimoneda', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cajitas' and column_name = 'es_inversion')),
  ('20261021145000_comprobantes_correo', to_regclass('public.comprobantes_correo') is not null),
  ('20261023125520_eliminar_modulo_tu_trabajo', to_regclass('public.documentos_negocio') is null
                                               and exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'aplicar_cambios_financieros')
                                               and not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'aplicar_cambios_financieros' and prosrc ilike '%documentos_negocio%')),
  ('20261023190000_permitir_cortesia_tras_vencer_pago', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'otorgar_premium_manual' and prosrc ilike '%''vencida''%')),
  ('20261024150000_biblioteca_contexto_ia', to_regclass('public.ia_contexto_documentos') is not null),
  ('20261106120000_permitir_mas_superadmins', not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'limitar_perfiles_admin')),
  ('20261121120000_ranking_de_racha', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'ranking_racha')),
  ('20261121220000_racha_dias_regalados', to_regclass('public.racha_dias_regalados') is not null),
  ('20261122120000_racha_bonos', to_regclass('public.racha_bonos') is not null),
  ('20261122140000_premium_regalo_visto', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'suscripciones' and column_name = 'regalo_visto_en')),
  ('20261122150000_premium_regalo_mensaje', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'suscripciones' and column_name = 'mensaje_regalo')),
  ('20261122170000_incentivos_de_racha', to_regclass('public.racha_premios') is not null),
  ('20261123120000_premios_racha_con_boton', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'reclamar_premios_racha')),
  ('20261124120000_busqueda_contexto_ia_flexible', exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'buscar_contexto_ia' and prosrc ilike '%tsvector_to_array%')),
  ('20261130120000_compras_google_play', to_regclass('public.compras_google_play') is not null),
  ('20261206120000_rendimiento_web', to_regclass('public.rendimiento_web') is not null),
  ('20261209120000_registro_eventos', to_regclass('public.registro_eventos') is not null),
  ('20261210120000_cerrar_permisos_perfiles_y_mantenimiento', not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'perfiles' and policyname = 'perfiles_editar_apodo')
                                                             and not has_table_privilege('authenticated', 'public.perfiles', 'update')),
  ('20261223120000_whatsapp_bot', to_regclass('public.whatsapp_vinculos') is not null and to_regclass('public.whatsapp_codigos') is not null),
  ('20261229120000_valoracion_respuestas_luki', exists (select 1 from pg_constraint where conname = 'ia_mensajes_valoracion_valida'))
)
select migracion as falta
  from comprobacion
 where not aplicada
 order by migracion;
