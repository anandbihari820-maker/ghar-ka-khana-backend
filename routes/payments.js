const express = require("express");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const router = express.Router();

const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret } = process.env;
const razorpay = keyId && keySecret ? new Razorpay({ key_id: keyId, key_secret: keySecret }) : null;
const arrangementColumns = "id, customer_id, monthly_amount, status";
const paymentColumns = "id, arrangement_id, gateway_order_id, amount, period, status";
const isUuid = (value) => typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const toPaise = (amount) => Math.round(Number(amount) * 100);

router.use(async (req, res, next) => {
  const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: "Sign in to continue with payment." });

  try {
    const { data, error } = await req.supabase.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: "Sign in again to continue with payment." });
    req.paymentUserId = data.user.id;
    next();
  } catch {
    res.status(500).json({ error: "Could not check your session. Try again." });
  }
});

async function getArrangement(supabase, id) {
  const { data, error } = await supabase.from("service_arrangements")
    .select(arrangementColumns).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

function paymentError(res, error, message) {
  if (error?.statusCode === 401) {
    return res.status(401).json({ error: "The payment provider could not authenticate the checkout." });
  }
  return res.status(500).json({ error: message });
}

// POST /api/payments/create-order — amount is in paise.
router.post("/create-order", async (req, res) => {
  const { arrangement_id, amount, currency = "INR", receipt } = req.body ?? {};
  if (!isUuid(arrangement_id) || !Number.isSafeInteger(amount) || amount < 100 || currency !== "INR"
    || (receipt !== undefined && (typeof receipt !== "string" || !/^[a-z0-9_-]{1,40}$/i.test(receipt)))) {
    return res.status(400).json({ error: "Provide an arrangement and an INR amount of at least 100 paise." });
  }
  if (!razorpay) return res.status(500).json({ error: "Online checkout is currently unavailable." });

  try {
    const arrangement = await getArrangement(req.supabase, arrangement_id);
    if (!arrangement || arrangement.customer_id !== req.paymentUserId) {
      return res.status(404).json({ error: "Payment arrangement not found." });
    }
    if (arrangement.status !== "active" || amount !== toPaise(arrangement.monthly_amount)) {
      return res.status(400).json({ error: "The arrangement or amount has changed. Refresh before paying." });
    }

    const period = new Intl.DateTimeFormat("en-IN", {
      month: "long", year: "numeric", timeZone: "Asia/Kolkata",
    }).format(new Date());
    const order = await razorpay.orders.create({
      amount,
      currency,
      receipt: receipt ?? `arr_${crypto.randomBytes(12).toString("hex")}`,
      notes: { arrangement_id: arrangement.id, customer_id: req.paymentUserId, period },
    });
    res.json({ order_id: order.id, amount: order.amount, currency: order.currency, key_id: keyId });
  } catch (error) {
    paymentError(res, error, "Could not start checkout. Try again.");
  }
});

router.post("/verify", async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body ?? {};
  if (typeof orderId !== "string" || !/^order_[a-z0-9]{1,64}$/i.test(orderId)
    || typeof paymentId !== "string" || !/^pay_[a-z0-9]{1,64}$/i.test(paymentId)
    || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) {
    return res.status(400).json({ error: "Payment verification details are missing or invalid." });
  }
  if (!razorpay) return res.status(500).json({ error: "Online checkout is currently unavailable." });

  const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest();
  if (!crypto.timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
    return res.status(400).json({ error: "Payment signature could not be verified." });
  }

  try {
    const order = await razorpay.orders.fetch(orderId);
    if (order.id !== orderId || order.notes?.customer_id !== req.paymentUserId
      || !isUuid(order.notes?.arrangement_id) || !order.notes?.period) {
      return res.status(400).json({ error: "Payment could not be matched to your arrangement." });
    }

    const [payment, arrangement] = await Promise.all([
      razorpay.payments.fetch(paymentId),
      getArrangement(req.supabase, order.notes.arrangement_id),
    ]);
    if (!arrangement || arrangement.customer_id !== req.paymentUserId
      || payment.id !== paymentId || payment.order_id !== order.id
      || order.currency !== "INR" || payment.currency !== order.currency
      || !Number.isSafeInteger(order.amount) || order.amount < 100 || payment.amount !== order.amount) {
      return res.status(400).json({ error: "Payment could not be matched to your arrangement or amount." });
    }
    if (payment.status !== "captured") {
      return res.status(409).json({ error: "Payment capture is not confirmed yet. Retry verification shortly." });
    }

    const { error: writeError } = await req.supabase.from("payments").upsert({
      arrangement_id: arrangement.id,
      amount: order.amount / 100,
      period: order.notes.period,
      status: "paid",
      gateway_payment_id: paymentId,
      gateway_order_id: orderId,
    }, { onConflict: "gateway_payment_id", ignoreDuplicates: true });
    if (writeError) throw writeError;

    const { data, error: readError } = await req.supabase.from("payments")
      .select(paymentColumns).eq("gateway_payment_id", paymentId).single();
    if (readError) throw readError;
    if (data.arrangement_id !== arrangement.id || data.gateway_order_id !== orderId || data.status !== "paid") {
      return res.status(409).json({ error: "This payment is already associated with a different record." });
    }
    res.json({ success: true, payment: data });
  } catch (error) {
    paymentError(res, error, "We couldn’t confirm this payment. Retry verification before paying again.");
  }
});

module.exports = router;
