-- Research-in-progress, parked and rejected ideas may be incomplete.
-- Full evidence is mandatory only for MVP or roadmap approval.
alter table public.product_ideas
  drop constraint if exists product_ideas_non_draft_requires_research_evidence;
alter table public.product_ideas
  add constraint product_ideas_non_draft_requires_research_evidence
  check (
    status not in ('approved_for_mvp','approved_for_roadmap')
    or (
      cardinality(source_urls) > 0
      and report_date is not null
      and length(trim(problem)) > 0
      and length(trim(pilot_plan)) > 0
      and length(trim(target_customers)) > 0
      and jsonb_typeof(risks) = 'array'
      and jsonb_array_length(risks) > 0
      and jsonb_typeof(scores) = 'object'
      and scores <> '{}'::jsonb
      and length(trim(next_step)) > 0
    )
  ) not valid;
alter table public.product_ideas
  validate constraint product_ideas_non_draft_requires_research_evidence;
