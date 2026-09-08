// Once a request is accepted, this turns it into an ongoing arrangement.
const express = require("express");
const router = express.Router();

// POST /api/arrangements — create the agreed deal after a chat.
router.post("/", async (req, res) => {
  const {
    request_id, customer_id, cook_id,
    meals, diet, start_date, monthly_amount, handover,
  } = req.body;

  const { data, error } = await req.supabase
    .from("service_arrangements")
    .insert([{ request_id, customer_id, cook_id, meals, diet, start_date, monthly_amount, handover }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

// GET /api/arrangements/:id — view one arrangement (for both sides).
router.get("/:id", async (req, res) => {
  const { data, error } = await req.supabase
    .from("service_arrangements")
    .select("*, payments(*)")
    .eq("id", req.params.id)
    .single();

  if (error) return res.status(404).json({ error: "Arrangement not found" });
  res.json(data);
});

// GET /api/arrangements/by-request/:requestId — find the arrangement
// (if any) tied to a connection request, so the chat page can show it
// again after you leave and come back.
router.get("/by-request/:requestId", async (req, res) => {
  const { data, error } = await req.supabase
    .from("service_arrangements")
    .select("*, payments(*)")
    .eq("request_id", req.params.requestId)
    .maybeSingle();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data); // null if none exists yet — that's expected
});

// POST /api/arrangements/:id/pay — record a monthly payment.
// (This is a placeholder — real card/UPI processing comes from a payment
// provider like Razorpay or Stripe; wiring that up is a good next step.)
router.post("/:id/pay", async (req, res) => {
  const { amount, period } = req.body;

  const { data, error } = await req.supabase
    .from("payments")
    .insert([{ arrangement_id: req.params.id, amount, period, status: "paid" }])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

module.exports = router;
