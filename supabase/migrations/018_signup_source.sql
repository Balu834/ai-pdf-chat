-- Migration 018: where a new account came from. One word of a fixed list,
-- saved once by the app (app/api/signup-source/route.js). Old accounts stay
-- empty, which means "not told".
-- The nine words are WORDS of lib/signup-source.mjs, in the same order;
-- test/signup-source.test.mjs proves that the two are equal.
-- Run in the Supabase SQL Editor BEFORE the app change ships: the hourly news
-- (lib/centre-news.mjs) reads this column. Safe to run twice.
-- Nothing here touches auth.users, handle_new_user or any trigger.

alter table public.profiles
  add column if not exists signup_source text;

do $$
begin
  alter table public.profiles
    add constraint profiles_signup_source_check
    check (signup_source is null or signup_source in
      ('google', 'instagram', 'facebook', 'youtube', 'linkedin', 'whatsapp', 'email', 'direct', 'other'));
exception
  when duplicate_object then null;
end $$;

comment on column public.profiles.signup_source is
  'First touch: where the new account came from. One word, saved once, never a full address.';

notify pgrst, 'reload schema';
