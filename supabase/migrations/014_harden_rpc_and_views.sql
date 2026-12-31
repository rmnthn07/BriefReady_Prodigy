-- Security hardening migration:
-- 1. Revoke default PUBLIC / anon / authenticated EXECUTE privileges on all public RPC functions
--    and explicitly grant EXECUTE only to service_role.
-- 2. Set security_invoker = true on dashboard views so views never bypass RLS.
-- 3. Add explicit builder ownership verification inside public.builder_approve().

-- ============================================================================
-- 1. Restrict RPC execution to service_role only
-- ============================================================================

do $$
declare
  v_sig text;
begin
  for v_sig in
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname in (
        'touch_updated_at',
        'lock_original_request',
        'lock_final_content',
        'block_mutation',
        'finalise_version',
        'create_next_draft',
        'share_draft',
        'builder_approve',
        'save_builder_question',
        'save_project_analysis',
        'save_round_reconciliation',
        'apply_round_proposals',
        'rotate_portal_link',
        'check_rate_limit',
        'get_or_create_workspace_builder'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', v_sig);
    execute format('grant execute on function %s to service_role', v_sig);
  end loop;
end $$;

-- Ensure future functions created in public schema do not grant execute to PUBLIC/anon/authenticated
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public grant execute on functions to service_role;

-- ============================================================================
-- 2. Enforce security_invoker on dashboard views (Postgres 15+)
-- ============================================================================

alter view if exists public.builder_dashboard_projects set (security_invoker = true);
alter view if exists public.builder_dashboard_clients set (security_invoker = true);

-- ============================================================================
-- 3. Defense-in-depth ownership check inside builder_approve()
-- ============================================================================

create or replace function public.builder_approve(
  p_version_id uuid,
  p_builder_id uuid,
  p_approver_name text
) returns final_briefs
language plpgsql as $$
declare
  v final_briefs%rowtype;
  v_name text := nullif(btrim(p_approver_name), '');
begin
  select fb.* into v
  from public.final_briefs fb
  join public.projects p on p.id = fb.project_id
  where fb.id = p_version_id
    and p.builder_id = p_builder_id
  for update of fb;

  if not found then
    raise exception 'final_brief % not found', p_version_id;
  end if;
  if v.status not in ('draft', 'shared') then
    raise exception 'cannot approve version in status %', v.status;
  end if;

  insert into public.version_approvals (version_id, role, builder_id, approver_name)
  values (v.id, 'builder', p_builder_id, v_name)
  on conflict (version_id, role) do nothing;

  update public.final_briefs
  set status = 'awaiting_client',
      shared_at = coalesce(shared_at, now())
  where id = v.id
  returning * into v;

  insert into public.approval_log (project_id, version_id, builder_id, actor, event)
    values (v.project_id, v.id, p_builder_id, 'builder', 'builder_approved');

  return v;
end;
$$;

revoke all on function public.builder_approve(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.builder_approve(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';
