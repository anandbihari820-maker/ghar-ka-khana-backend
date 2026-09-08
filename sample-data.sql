-- Ghar Ka Khana — sample data for testing
-- Run this in Supabase: SQL Editor → New query → paste → Run
--
-- Why the ALTER TABLE line: profiles.id normally must match a real
-- signed-up user (via Supabase Auth). Since we haven't built sign-up
-- yet, this temporarily removes that requirement so we can insert
-- test people directly. We'll restore the real link when auth is built.

alter table profiles drop constraint if exists profiles_id_fkey;

-- One demo customer (this ID is also hardcoded in the website's code
-- as DEMO_CUSTOMER_ID, standing in for "the logged-in user" until
-- real login exists)
insert into profiles (id, role, full_name, phone_verified, locality)
values ('11111111-1111-1111-1111-111111111111', 'customer', 'Rahul (Demo Customer)', true, 'Sonipat')
on conflict (id) do nothing;

-- Three demo home cooks
insert into profiles (id, role, full_name, phone_verified, identity_verified, address_verified, locality)
values
  ('22222222-2222-2222-2222-222222222222', 'cook', 'Sunita Devi', true, true, true, 'Sonipat'),
  ('33333333-3333-3333-3333-333333333333', 'cook', 'Poonam Sharma', true, true, false, 'Sonipat'),
  ('44444444-4444-4444-4444-444444444444', 'cook', 'Manju Singh', true, false, false, 'Sonipat')
on conflict (id) do nothing;

insert into cook_profiles (id, bio, cuisine, veg_type, meals, capacity_total, capacity_used, price_per_month, pickup_available, delivery_available, hygiene_verified, accepting_customers)
values
  ('22222222-2222-2222-2222-222222222222',
   'I cook regular vegetarian North Indian and Bihari food at home — dal, sabzi, roti, rice, same as my own family eats.',
   'North Indian & Bihari', 'veg', array['lunch','dinner'], 4, 2, 2500, true, false, true, true),
  ('33333333-3333-3333-3333-333333333333',
   'Simple ghar ka khana — light on oil, fresh roti every day. Lunch only for now.',
   'Punjabi home-style', 'veg', array['lunch'], 5, 2, 2200, true, true, false, true),
  ('44444444-4444-4444-4444-444444444444',
   'New to this — cooking dinner for my own family and can easily stretch to a few more.',
   'UP home-style', 'veg', array['dinner'], 4, 1, 2000, true, false, false, true)
on conflict (id) do nothing;
