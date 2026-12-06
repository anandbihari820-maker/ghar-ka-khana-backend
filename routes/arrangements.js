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

router.post("/:id/pay", (req, res) => {
  res.status(410).json({ error: "Use Razorpay Checkout to pay for this arrangement." });
});

module.exports = router;
