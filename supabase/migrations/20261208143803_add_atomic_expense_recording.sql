alter table public.financial_accounts alter column currency set default 'IRT';
create function private.record_expense(p_account_id uuid,p_title text,p_category text,p_amount_toman bigint,p_expense_date date default current_date,p_notes text default null,p_receipt_url text default null)
returns uuid language plpgsql security definer set search_path to public,pg_temp
as $function$
declare v_user_id uuid:=auth.uid();v_expense_id uuid;
begin
 if v_user_id is null or not private.can_manage_finance() then raise exception 'Finance permission required'; end if;
 if length(trim(coalesce(p_title,''))) not between 2 and 180 then raise exception 'Expense title must contain between 2 and 180 characters'; end if;
 if length(trim(coalesce(p_category,''))) not between 2 and 80 then raise exception 'Expense category must contain between 2 and 80 characters'; end if;
 if p_amount_toman is null or p_amount_toman<=0 or p_amount_toman>1000000000000 then raise exception 'Expense amount is outside the permitted range'; end if;
 if p_receipt_url is not null and length(p_receipt_url)>2048 then raise exception 'Receipt URL is too long'; end if;
 perform 1 from public.financial_accounts where id=p_account_id and is_active=true for update;
 if not found then raise exception 'Active financial account not found'; end if;
 insert into public.expenses(title,category,amount_toman,expense_date,receipt_url,notes,created_by)
 values(trim(p_title),trim(p_category),p_amount_toman,coalesce(p_expense_date,current_date),nullif(trim(coalesce(p_receipt_url,'')),''),left(coalesce(p_notes,''),2000),v_user_id)
 returning id into v_expense_id;
 insert into public.financial_transactions(account_id,direction,amount_toman,category,reference_type,reference_id,description,occurred_at,created_by)
 values(p_account_id,'out',p_amount_toman,trim(p_category),'expense',v_expense_id,trim(p_title),coalesce(p_expense_date,current_date)::timestamp at time zone 'UTC',v_user_id);
 return v_expense_id;
end;
$function$;
revoke all on function private.record_expense(uuid,text,text,bigint,date,text,text) from public,anon;
grant execute on function private.record_expense(uuid,text,text,bigint,date,text,text) to authenticated,service_role;
create function public.record_expense(p_account_id uuid,p_title text,p_category text,p_amount_toman bigint,p_expense_date date default current_date,p_notes text default null,p_receipt_url text default null)
returns uuid language sql security invoker set search_path to public,pg_temp
as $function$ select private.record_expense(p_account_id,p_title,p_category,p_amount_toman,p_expense_date,p_notes,p_receipt_url); $function$;
revoke all on function public.record_expense(uuid,text,text,bigint,date,text,text) from public,anon;
grant execute on function public.record_expense(uuid,text,text,bigint,date,text,text) to authenticated,service_role;
