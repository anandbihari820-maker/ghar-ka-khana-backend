# Ghar Ka Khana — Backend

This is the "brain" behind the website: it stores data (cooks, customers,
requests, arrangements) and answers questions from the website
("who's near me?", "send this request").

You do **not** need to understand the code to get this running. Follow the
steps below in order. If anything shows an error, copy-paste the exact
error message to Claude and ask what it means — that's completely normal,
even professional developers do this constantly.

## Before you start

Make sure you've done these (covered in the setup card earlier):
- [ ] Installed **Node.js** (nodejs.org → LTS version)
- [ ] Created a free **Supabase** account and a new project
- [ ] Have your **Project URL** and **anon/service key** from Supabase → Project Settings → API

## Step 1 — Create your database tables

1. Open your project on supabase.com
2. In the left sidebar, click **SQL Editor**
3. Click **New query**
4. Open `schema.sql` (in this folder), copy everything in it, paste it into the query box
5. Click **Run** (bottom right)

You should see "Success. No rows returned." That means your database now
has all the tables this app needs — cooks, customers, requests, and so on.

## Step 2 — Add your keys

1. In this folder, find the file called `.env.example`
2. Make a copy of it and rename the copy to exactly `.env` (just those 4 characters, no `.example`)
3. Open `.env` in VS Code
4. Replace the placeholder values with your real Supabase URL and key
5. Save the file

**Important:** never share your `.env` file or upload it to GitHub —
those keys let anyone read/write your database.

## Step 3 — Install the pieces this code depends on

1. Open VS Code
2. Open this `backend` folder (File → Open Folder)
3. Open the built-in Terminal (Terminal → New Terminal, at the top menu)
4. Type this and press Enter:
   ```
   npm install
   ```
   This downloads the small libraries the code uses (Express, the Supabase
   connector, etc). You'll see a new `node_modules` folder appear — that's
   normal, don't touch it.

## Step 4 — Run the server

In that same terminal, type:
```
npm start
```

If it worked, you'll see:
```
Server running at http://localhost:4000
```

Open a browser and go to `http://localhost:4000` — you should see
"Ghar Ka Khana backend is running." That means it's alive.

To stop it later, click into the terminal and press `Ctrl + C`.

## What each file does

| File | What it's for |
|---|---|
| `schema.sql` | Defines the database tables (run once, in Supabase) |
| `server.js` | Starts the server and wires everything together |
| `routes/cooks.js` | Browsing/searching home cooks (the Discover page) |
| `routes/connections.js` | The "Request to Connect" flow |
| `routes/arrangements.js` | Ongoing deals and payments |
| `.env` | Your private keys (you create this, never share it) |

## Trying it out

Once the server is running, you can test it without any frontend using a
free tool like **Postman** or even just your browser for GET requests:

- `http://localhost:4000/api/cooks` — list all cooks accepting customers
- `http://localhost:4000/api/cooks?veg=veg&meal=dinner` — filtered list

To actually create data (a cook, a customer), you'll add rows via the
Supabase dashboard (Table Editor) for now — connecting real sign-up/login
is the next step (see below).

## What's next (not built yet)

- **Real login/signup** — Supabase Auth handles this, but the website
  needs to be wired up to call it (I can build this next)
- **Connecting this to the website you already have** — right now the
  frontend (GharKaKhana.jsx) uses fake sample data; it needs to call
  these API endpoints instead
- **Real payments** — the `/pay` endpoint just records that a payment
  happened; real money needs a provider like Razorpay
- **Putting this online** so it's not just on your laptop — free options
  like Railway or Render can host it in a few clicks once you're ready

Tell me which of these you want to tackle next and I'll build it the same
way — with the code plus plain steps to run it.
