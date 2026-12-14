-- =============================================================================
-- 0010 · Permitir a administración purgar registros de coro infantil tras exportar
-- =============================================================================

drop policy if exists respuestas_registro_coro_infantil_admin_delete on public.respuestas_registro_coro_infantil;
create policy respuestas_registro_coro_infantil_admin_delete
    on public.respuestas_registro_coro_infantil
    for delete to authenticated
    using (public.es_admin());

grant delete on public.respuestas_registro_coro_infantil to authenticated;
