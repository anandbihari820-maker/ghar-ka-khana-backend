// Handles "Request to Connect" — a customer asking a cook to serve them.
const express = require("express");
const router = express.Router();
router.use(require("./requireProfile"));

async function withCookProfiles(supabase, requests) {
  if (requests.length === 0) return { data: requests };

  const cookIds = [...new Set(requests.map((request) => request.cook_id))];
  const { data: cooks, error } = await supabase
    .from("cook_profiles")
    .select("id, price_per_month, profiles(full_name)")
    .in("id", cookIds);
  if (error) return { error };

  const cooksById = new Map(cooks.map((cook) => [cook.id, cook]));
  return {
    data: requests.map((request) => ({
      ...request,
      cook_profiles: cooksById.get(request.cook_id) ?? null,
    })),
  };
}

// POST /api/connections — customer sends a request to a cook.
// If they already have an active (pending or accepted) request with
// this same cook, reuse it instead of creating a duplicate.
router.post("/", async (req, res) => {
  const { cook_id, meal, portions, message } = req.body;
  const customer_id = req.viewerId;

  const { data: existing, error: lookupError } = await req.supabase
    .from("connection_requests")
    .select("*")
    .eq("customer_id", customer_id)
    .eq("cook_id", cook_id)
    .in("status", ["pending", "accepted"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lookupError) return res.status(500).json({ error: lookupError.message });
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
  if (req.params.cookId !== req.viewerId) return res.status(403).json({ error: "Access denied." });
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
    .eq("cook_id", req.viewerId)
    .eq("id", req.params.id)
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

// GET /api/connections/customer/:customerId — requests a customer has sent.
router.get("/customer/:customerId", async (req, res) => {
  if (req.params.customerId !== req.viewerId) return res.status(403).json({ error: "Access denied." });
  const { data, error } = await req.supabase
    .from("connection_requests")
    .select("*")
    .eq("customer_id", req.params.customerId)
    .order("created_at", { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  const result = await withCookProfiles(req.supabase, data);
  if (result.error) return res.status(500).json({ error: result.error.message });
  res.json(result.data);
});

// GET /api/connections/:id — full detail for one request (for the chat page).
router.get("/:id", async (req, res) => {
  const { data, error } = await req.supabase
    .from("connection_requests")
    .select("*, customer:profiles!connection_requests_customer_id_fkey(full_name)")
    .eq("id", req.params.id)
    .single();

  if (error) return res.status(404).json({ error: "Request not found" });
  if (data.customer_id !== req.viewerId && data.cook_id !== req.viewerId) {
    return res.status(403).json({ error: "Access denied." });
  }
  const result = await withCookProfiles(req.supabase, [data]);
  if (result.error) return res.status(500).json({ error: result.error.message });
  res.json(result.data[0]);
});

router.use("/:id/messages", async (req, res, next) => {
  const { data, error } = await req.supabase.from("connection_requests")
    .select("cook_id, customer_id").eq("id", req.params.id).maybeSingle();
  if (error) return res.status(500).json({ error: "Could not check request." });
  if (!data || (data.cook_id !== req.viewerId && data.customer_id !== req.viewerId)) {
    return res.status(403).json({ error: "Access denied." });
  }
  next();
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
  const { body } = req.body;

  const { data, error } = await req.supabase
    .from("messages")
    .insert([{ request_id: req.params.id, sender_id: req.viewerId, body }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

module.exports = router;
