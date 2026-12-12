begin;
create table if not exists public.product_questions (
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.products(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 question text not null check (char_length(btrim(question)) between 5 and 1200),
 answer text check (answer is null or char_length(btrim(answer)) between 2 and 2000),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 answered_by uuid references auth.users(id) on delete set null,
 answered_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists product_questions_public_idx on public.product_questions(product_id,status,created_at desc);
create index if not exists product_questions_owner_idx on public.product_questions(user_id,created_at desc);
drop trigger if exists product_questions_set_updated_at on public.product_questions;
create trigger product_questions_set_updated_at before update on public.product_questions for each row execute function public.set_updated_at();
alter table public.product_questions enable row level security;
drop policy if exists "product questions public approved read" on public.product_questions;
create policy "product questions public approved read" on public.product_questions for select to anon,authenticated using (status='approved' or user_id=(select auth.uid()) or private.can_edit_content());
drop policy if exists "product questions authenticated insert" on public.product_questions;
create policy "product questions authenticated insert" on public.product_questions for insert to authenticated with check (
 user_id=(select auth.uid()) and status='pending' and exists (
  select 1 from public.products p where p.id=product_id and p.status='published' and p.is_demo=false and (p.seller_store_id is null or p.review_status='approved')
 )
);
drop policy if exists "product questions owner update pending" on public.product_questions;
create policy "product questions owner update pending" on public.product_questions for update to authenticated using (user_id=(select auth.uid()) and status='pending') with check (user_id=(select auth.uid()) and status='pending');
drop policy if exists "product questions admin update" on public.product_questions;
create policy "product questions admin update" on public.product_questions for update to authenticated using (private.can_edit_content()) with check (private.can_edit_content());
drop policy if exists "product questions owner delete pending" on public.product_questions;
create policy "product questions owner delete pending" on public.product_questions for delete to authenticated using (user_id=(select auth.uid()) and status='pending');
grant select on public.product_questions to anon,authenticated;
grant insert,update,delete on public.product_questions to authenticated;
create or replace function public.answer_product_question(p_question_id uuid,p_answer text)
returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_question public.product_questions%rowtype; v_store_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if char_length(btrim(coalesce(p_answer,'')))<2 or char_length(p_answer)>2000 then raise exception 'Answer must contain between 2 and 2000 characters'; end if;
 select q.* into v_question from public.product_questions q where q.id=p_question_id for update;
 if not found then raise exception 'Question not found'; end if;
 if v_question.status<>'approved' then raise exception 'Question is not approved'; end if;
 select p.seller_store_id into v_store_id from public.products p where p.id=v_question.product_id;
 if not private.can_edit_content() and (v_store_id is null or not private.is_store_owner(v_store_id)) then raise exception 'Not authorized to answer this product question'; end if;
 update public.product_questions set answer=btrim(p_answer),answered_by=auth.uid(),answered_at=now(),updated_at=now() where id=p_question_id;
 return true;
end;
$$;
revoke all on function public.answer_product_question(uuid,text) from public,anon;
grant execute on function public.answer_product_question(uuid,text) to authenticated;
commit;
