-- BriefReady: Anonymous per-browser workspaces
-- Additive migration on top of 001..011.
-- Does NOT drop existing users, projects, builder_sessions, or auth columns.
-- Obsolete auth objects retained for later cleanup:
--   - table: public.builder_sessions (and index builder_sessions_builder_idx)
--   - columns on public.builders: email, password_hash, last_login_at

-- ============================================================================
-- 1. Map SHA-256 hash of anonymous workspace token to a builders row
-- ============================================================================

alter table public.builders
  add column if not exists workspace_token_hash text;

create unique index if not exists builders_workspace_token_hash_uq
  on public.builders (workspace_token_hash)
  where workspace_token_hash is not null;

-- ============================================================================
-- 2. Atomic, concurrency-safe workspace row creation
-- ============================================================================

create or replace function public.get_or_create_workspace_builder(
  p_token_hash text
) returns table (
  id uuid,
  email citext,
  display_name text,
  is_active boolean,
  created_at timestamptz,
  last_login_at timestamptz,
  notifications_seen_at timestamptz
)
language plpgsql as $$
declare
  v_hash text := lower(btrim(p_token_hash));
  v_placeholder_email text;
begin
  if v_hash is null or v_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_workspace_token_hash';
  end if;

  select b.id, b.email, b.display_name, b.is_active, b.created_at, b.last_login_at, b.notifications_seen_at
  into id, email, display_name, is_active, created_at, last_login_at, notifications_seen_at
  from public.builders b
  where b.workspace_token_hash = v_hash
    and b.is_active = true
  limit 1;

  if found then
    return next;
    return;
  end if;

  v_placeholder_email := 'ws-' || v_hash || '@workspace.briefready.local';

  insert into public.builders (
    email,
    display_name,
    password_hash,
    is_active,
    workspace_token_hash
  )
  values (
    v_placeholder_email,
    'My Workspace',
    '!workspace',
    true,
    v_hash
  )
  on conflict (workspace_token_hash) where workspace_token_hash is not null do nothing;

  return query
  select b.id, b.email, b.display_name, b.is_active, b.created_at, b.last_login_at, b.notifications_seen_at
  from public.builders b
  where b.workspace_token_hash = v_hash
    and b.is_active = true
  limit 1;
end;
$$;

grant execute on function public.get_or_create_workspace_builder(text) to service_role;

-- ============================================================================
-- 3. Update builder_approve to store builder approver_name at approval time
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
  select * into v from final_briefs where id = p_version_id for update;
  if not found then
    raise exception 'final_brief % not found', p_version_id;
  end if;
  if v.status not in ('draft', 'shared') then
    raise exception 'cannot approve version in status %', v.status;
  end if;

  insert into version_approvals (version_id, role, builder_id, approver_name)
  values (v.id, 'builder', p_builder_id, v_name)
  on conflict (version_id, role) do nothing;

  update final_briefs
  set status = 'awaiting_client',
      shared_at = coalesce(shared_at, now())
  where id = v.id
  returning * into v;

  insert into approval_log (project_id, version_id, builder_id, actor, event)
    values (v.project_id, v.id, p_builder_id, 'builder', 'builder_approved');

  return v;
end;
$$;

grant execute on function public.builder_approve(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';
