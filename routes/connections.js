// Handles "Request to Connect" — a customer asking a cook to serve them.
const express = require("express");
const router = express.Router();
router.use(require("./requireProfile"));

async function withCookProfiles(supabase, requests) {
  if (requests.length === 0) return { data: requests };

  const cookIds = [...new Set(requests.map((request) => request.cook_id))];
  const { data: cooks, error } = await supabase
    .from("cook_profiles")
    .select("id, price_per_month, profiles!inner(full_name)")
    .eq("profiles.role", "cook")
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
  if (req.viewerRole !== "customer") return res.status(403).json({ error: "Only customers can request meals." });
  const { cook_id, meal, portions, message } = req.body;
  const { data: listing, error: listingError } = await req.supabase.from("cook_profiles")
    .select("id, profiles!inner(role)").eq("id", cook_id).eq("profiles.role", "cook").maybeSingle();
  if (listingError) return res.status(500).json({ error: "Could not check listing." });
  if (!listing || cook_id === req.viewerId) return res.status(404).json({ error: "Cook not found." });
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
  if (req.viewerRole !== "cook" || req.params.cookId !== req.viewerId) return res.status(403).json({ error: "Access denied." });
  const { data, error } = await req.supabase
    .from("connection_requests")
    .select("*, profiles!connection_requests_customer_id_fkey!inner(full_name)")
    .eq("profiles.role", "customer")
    .eq("cook_id", req.params.cookId)
    .in("status", ["pending", "accepted"])
    .order("created_at", { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// Check the current role on both sides, including requests made before
// a customer switched to a cook profile. Never authorize by ID alone.
router.param("id", async (req, res, next, id) => {
  const { data, error } = await req.supabase.from("connection_requests")
    .select("*, customer:profiles!connection_requests_customer_id_fkey!inner(full_name)")
    .eq("customer.role", "customer")
    .eq(req.participantColumn, req.viewerId)
    .eq("id", id)
    .maybeSingle();
  if (error) return res.status(500).json({ error: "Could not check request." });
  if (!data) return res.status(404).json({ error: "Request not found." });
  req.mealRequest = data;
  next();
});

// PATCH /api/connections/:id — cook accepts or declines.
router.patch("/:id", async (req, res) => {
  if (req.viewerRole !== "cook") return res.status(403).json({ error: "Only cooks can respond." });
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
  if (req.viewerRole !== "customer" || req.params.customerId !== req.viewerId) return res.status(403).json({ error: "Access denied." });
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
  const result = await withCookProfiles(req.supabase, [req.mealRequest]);
  if (result.error) return res.status(500).json({ error: result.error.message });
  res.json(result.data[0]);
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
