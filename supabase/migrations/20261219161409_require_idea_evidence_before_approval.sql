-- Do not allow an idea to move beyond draft without research evidence and an executable pilot outline.
alter table public.product_ideas
  add constraint product_ideas_non_draft_requires_research_evidence
  check (
    status = 'draft'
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
