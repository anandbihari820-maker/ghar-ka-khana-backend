// Real payment flow using Razorpay (test mode by default).
// "Test mode" keys process fake test cards/UPI — same flow as real
// money, but nothing actually charges until you switch to live keys
// after completing Razorpay's business verification.
const express = require("express");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const router = express.Router();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// POST /api/payments/create-order — start a payment.
// amount is in rupees; Razorpay wants paise (rupees x 100).
router.post("/create-order", async (req, res) => {
  const { amount } = req.body;
  try {
    const order = await razorpay.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: `arr_${Date.now()}`,
    });
    res.json({ order_id: order.id, amount: order.amount, key_id: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    res.status(500).json({ error: err.message || "Could not start payment" });
  }
});

// POST /api/payments/verify — called after the checkout popup succeeds.
// Confirms the payment is genuine (not spoofed by the browser) before
// recording it, using Razorpay's signature-check recipe.
router.post("/verify", async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    arrangement_id,
    amount,
    period,
  } = req.body;

  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (expected !== razorpay_signature) {
    return res.status(400).json({ error: "Payment could not be verified" });
  }

  const { data, error } = await req.supabase
    .from("payments")
    .insert([
      {
        arrangement_id,
        amount,
        period,
        status: "paid",
        gateway_payment_id: razorpay_payment_id,
        gateway_order_id: razorpay_order_id,
      },
    ])
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

module.exports = router;
