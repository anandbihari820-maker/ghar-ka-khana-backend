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

Use a customer account with a completed profile. Only customers can browse cooks. Cooks can manage their own photos and see customer requests addressed to them. Send the current Supabase access token
in the `Authorization: Bearer <access_token>` header. Requests without a login
receive HTTP 401. Run `node --test` to check access control locally.

- `http://localhost:4000/api/cooks` — list all cooks accepting customers
- `http://localhost:4000/api/cooks?veg=veg&meal=dinner` — filtered list
