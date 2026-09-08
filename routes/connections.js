// Handles "Request to Connect" — a customer asking a cook to serve them.
const express = require("express");
const router = express.Router();

// POST /api/connections — customer sends a request to a cook.
// If they already have an active (pending or accepted) request with
// this same cook, reuse it instead of creating a duplicate.
router.post("/", async (req, res) => {
  const { customer_id, cook_id, meal, portions, message } = req.body;

  const { data: existing } = await req.supabase
    .from("connection_requests")
    .select("*")
    .eq("customer_id", customer_id)
    .eq("cook_id", cook_id)
    .in("status", ["pending", "accepted"])
    .maybeSingle();

  if (existing) {
    return res.json({ ...existing, already_existed: true });
  }

  const { data, error } = await req.supabase
    .from("connection_requests")
    .insert([{ customer_id, cook_id, meal, portions, message }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

// GET /api/connections/cook/:cookId — requests for a cook (pending or already
// accepted, so accepting one doesn't make it disappear from view).
router.get("/cook/:cookId", async (req, res) => {
  const { data, error } = await req.supabase
    .from("connection_requests")
    .select("*, profiles!connection_requests_customer_id_fkey(full_name)")
    .eq("cook_id", req.params.cookId)
    .in("status", ["pending", "accepted"])
    .order("created_at", { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// PATCH /api/connections/:id — cook accepts or declines.
router.patch("/:id", async (req, res) => {
  const { status } = req.body; // "accepted" or "declined"

  const { data, error } = await req.supabase
    .from("connection_requests")
    .update({ status })
    .eq("id", req.params.id)
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

// GET /api/connections/customer/:customerId — requests a customer has sent.
router.get("/customer/:customerId", async (req, res) => {
  const { data, error } = await req.supabase
    .from("connection_requests")
    .select("*, cook_profiles!inner(id, profiles!inner(full_name))")
    .eq("customer_id", req.params.customerId)
    .order("created_at", { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// GET /api/connections/:id — full detail for one request (for the chat page).
router.get("/:id", async (req, res) => {
  const { data, error } = await req.supabase
    .from("connection_requests")
    .select(
      "*, customer:profiles!connection_requests_customer_id_fkey(full_name), cook_profiles!inner(id, price_per_month, profiles!inner(full_name))"
    )
    .eq("id", req.params.id)
    .single();

  if (error) return res.status(404).json({ error: "Request not found" });
  res.json(data);
});

// GET /api/connections/:id/messages — the chat thread for one request.
router.get("/:id/messages", async (req, res) => {
  const { data, error } = await req.supabase
    .from("messages")
    .select("*")
    .eq("request_id", req.params.id)
    .order("created_at", { ascending: true });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// POST /api/connections/:id/messages — send a chat message.
router.post("/:id/messages", async (req, res) => {
  const { sender_id, body } = req.body;

  const { data, error } = await req.supabase
    .from("messages")
    .insert([{ request_id: req.params.id, sender_id, body }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

module.exports = router;
