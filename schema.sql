-- Ghar Ka Khana — database schema
-- Paste this into Supabase: your project → SQL Editor → New query → Run

-- People. Supabase Auth already creates a hidden "auth.users" table when
-- someone signs up — this table adds the extra info we need about them.
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('customer', 'cook', 'admin')),
  full_name text not null,
  phone text,
  phone_verified boolean default false,
  identity_verified boolean default false,
  address_verified boolean default false,
  locality text,
  state text,
  district text,
  pincode text check (pincode ~ '^[1-9][0-9]{5}$'),
  latitude double precision,
  longitude double precision,
  created_at timestamptz default now()
);

create index profiles_pincode_idx on profiles (pincode) where pincode is not null;

-- Extra details only a home cook has.
create table cook_profiles (
  id uuid primary key references profiles(id) on delete cascade,
  bio text,
  cuisine text,
  veg_type text check (veg_type in ('veg', 'nonveg', 'both')),
  meals text[] default '{}',              -- e.g. {"lunch","dinner"}
  capacity_total int default 0,           -- how many extra portions, total
  capacity_used int default 0,            -- how many are currently taken
  price_per_month numeric,
  pickup_available boolean default false,
  delivery_available boolean default false,
  hygiene_verified boolean default false,
  accepting_customers boolean default true,
  created_at timestamptz default now()
);

-- A customer's request to a cook.
create table connection_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references profiles(id) not null,
  cook_id uuid references cook_profiles(id) not null,
  meal text not null,
  portions int not null default 1,
  message text,
  status text default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz default now()
);

-- In-app chat tied to a request.
create table messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references connection_requests(id) not null,
  sender_id uuid references profiles(id) not null,
  body text not null,
  created_at timestamptz default now()
);

-- Once both sides agree, this is the ongoing deal.
create table service_arrangements (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references connection_requests(id),
  customer_id uuid references profiles(id) not null,
  cook_id uuid references cook_profiles(id) not null,
  meals text[] not null,
  diet text,
  start_date date,
  monthly_amount numeric,
  handover text check (handover in ('pickup','delivery')),
  status text default 'active' check (status in ('active','paused','ended')),
  created_at timestamptz default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  arrangement_id uuid references service_arrangements(id) not null,
  amount numeric not null,
  period text,                             -- e.g. "September 2026"
  status text default 'paid' check (status in ('pending','paid','failed','refunded')),
  gateway_payment_id text unique,
  gateway_order_id text,
  created_at timestamptz default now()
);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  arrangement_id uuid references service_arrangements(id) not null,
  customer_id uuid references profiles(id) not null,
  cook_id uuid references cook_profiles(id) not null,
  food int check (food between 1 and 5),
  reliability int check (reliability between 1 and 5),
  timeliness int check (timeliness between 1 and 5),
  hygiene int check (hygiene between 1 and 5),
  comment text,
  created_at timestamptz default now()
);

create table complaints (
  id uuid primary key default gen_random_uuid(),
  arrangement_id uuid references service_arrangements(id),
  filed_by uuid references profiles(id) not null,
  category text,
  details text,
  status text default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz default now()
);

-- Security: make sure people can only see/edit what they're allowed to.
alter table profiles enable row level security;
alter table cook_profiles enable row level security;
alter table connection_requests enable row level security;
alter table messages enable row level security;
alter table service_arrangements enable row level security;

-- Listings are served by the authenticated backend. Cooks can read their own row.
revoke select on cook_profiles from anon, public;
create policy "cooks read own listing" on cook_profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "users read their own profile" on profiles
  for select using (auth.uid() = id);
create policy "users update their own profile" on profiles
  for update using (auth.uid() = id);

-- Requests/messages/arrangements: only the two people involved can see them.
create policy "involved parties see requests" on connection_requests
  for select using (auth.uid() = customer_id or auth.uid() = cook_id);
create policy "customers create requests" on connection_requests
  for insert with check (auth.uid() = customer_id);
create policy "involved parties see messages" on messages
  for select using (
    auth.uid() in (
      select customer_id from connection_requests where id = request_id
      union select cook_id from connection_requests where id = request_id
    )
  );
create policy "involved parties see arrangements" on service_arrangements
  for select using (auth.uid() = customer_id or auth.uid() = cook_id);
