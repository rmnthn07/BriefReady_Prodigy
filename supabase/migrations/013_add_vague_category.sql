-- Additive migration: add fourth requirement classification 'vague'
-- alongside 'confirmed', 'unclear', and 'missing'.
-- Does NOT modify or reclassify any existing rows.

-- 1. Drop the existing category check constraint on public.requirements (name-safe).
do $$
declare
  v_constraint_name text;
begin
  select c.conname into v_constraint_name
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'requirements'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%category%'
    and pg_get_constraintdef(c.oid) ilike '%confirmed%'
    and pg_get_constraintdef(c.oid) ilike '%unclear%'
    and pg_get_constraintdef(c.oid) ilike '%missing%'
    and c.conname <> 'requirements_evidence_rule'
  limit 1;

  if v_constraint_name is not null then
    execute format('alter table public.requirements drop constraint %I', v_constraint_name);
  end if;
end $$;

alter table public.requirements
  add constraint requirements_category_check
  check (category in ('confirmed', 'vague', 'unclear', 'missing'));

-- Note: requirements_evidence_rule already enforces that every category <> 'missing'
-- (including 'vague') carries a non-null evidence_quote unless evidence_source = 'builder'.

-- 2. Append vague_count to builder_dashboard_projects view (additive column at end).
create or replace view public.builder_dashboard_projects as
select
  p.id            as project_id,
  p.builder_id,
  p.name,
  p.status        as project_status,
  p.client_id,
  c.name          as client_name,
  c.company       as client_company,
  p.created_at,
  p.updated_at,
  p.archived_at,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'unclear' and r.scope_outcome = 'active')   as unclear_count,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'missing' and r.scope_outcome = 'active')   as missing_count,
  (select count(*) from change_proposals cp
     where cp.project_id = p.id and cp.status = 'pending')                                  as pending_changes,
  (select count(*) from share_links sl
     where sl.project_id = p.id and sl.kind = 'questions'
       and sl.submitted_at is null and not sl.revoked)                                      as awaiting_client_answers,
  (select fb.version from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_version,
  (select fb.status from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_status,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'confirmed' and r.scope_outcome = 'active') as confirmed_count,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'vague' and r.scope_outcome = 'active')     as vague_count
from projects p
left join clients c on c.id = p.client_id;

notify pgrst, 'reload schema';
