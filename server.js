// Ghar Ka Khana — backend API server
// This is the "middleman": the website asks this server for data,
// this server asks Supabase (the database), and hands the answer back.

const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { createClient } = require("@supabase/supabase-js");

const app = express();
app.use(cors());
app.use(express.json());

// Connect to your Supabase project using the keys from your .env file.
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// Make the connection available to every route file.
app.use((req, res, next) => {
  req.supabase = supabase;
  next();
});

app.get("/", (req, res) => {
  res.send("Ghar Ka Khana backend is running.");
});

app.use("/api/cooks", require("./routes/cooks"));
app.use("/api/connections", require("./routes/connections"));
app.use("/api/arrangements", require("./routes/arrangements"));
app.use("/api/payments", require("./routes/payments"));

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
