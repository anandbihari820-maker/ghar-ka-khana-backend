// Everything related to browsing and viewing home cooks.
const express = require("express");
const router = express.Router();
router.use(require("./requireProfile"));
router.use("/:id/photos", require("./cookPhotos"));
// Owner photo management is mounted above. Only customers browse listings.
router.get(["/", "/:id"], (req, res, next) => {
  if (req.viewerRole !== "customer") return res.status(403).json({ error: "Only customers can browse cooks." });
  next();
});
const approximateCoordinate = (coordinate) => Number.isFinite(coordinate)
  ? Math.round(coordinate * 100) / 100
  : null;

const isAreaName = (value) => typeof value === "string" && value.length <= 100 && Boolean(value.trim());

// GET /api/cooks?state=Delhi&district=New%20Delhi&pincode=110001
// Powers the Discover page — list nearby cooks, with filters.
router.get("/", async (req, res) => {
  const { veg, meal, state, district, pincode } = req.query;
  if (state !== undefined && !isAreaName(state)) {
    return res.status(400).json({ error: "Choose a valid state or union territory." });
  }
  if (district !== undefined && (!state || !isAreaName(district))) {
    return res.status(400).json({ error: "Choose a state and a valid district." });
  }
  if (pincode !== undefined && (typeof pincode !== "string" || !/^[1-9]\d{5}$/.test(pincode))) {
    return res.status(400).json({ error: "Enter a valid 6-digit PIN code." });
  }
  const supabase = req.supabase;

  let query = supabase
    .from("cook_profiles")
    .select("*, profiles!inner(full_name, locality, state, district, pincode, latitude, longitude)")
    .eq("profiles.role", "cook")
    .eq("accepting_customers", true);

  if (veg && veg !== "any") query = query.or(`veg_type.eq.${veg},veg_type.eq.both`);
  if (meal && meal !== "any") query = query.contains("meals", [meal]);
  if (state) query = query.eq("profiles.state", state.trim());
  if (district) query = query.eq("profiles.district", district.trim());
  if (pincode) query = query.eq("profiles.pincode", pincode);

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  const reviewMap = new Map();
  if (data.length) {
    const { data: ratings } = await supabase.from("reviews")
      .select("cook_id, food")
      .not("food", "is", null)
      .in("cook_id", data.map((cook) => cook.id));
    for (const { cook_id, food } of ratings ?? []) {
      if (!reviewMap.has(cook_id)) reviewMap.set(cook_id, []);
      reviewMap.get(cook_id).push({ food });
    }
  }
  res.set("X-Location-Precision", "approximate").json(data.map(({ profiles, ...cook }) => ({
    ...cook,
    reviews: reviewMap.get(cook.id) ?? [],
    profiles: profiles && {
      ...profiles,
      latitude: approximateCoordinate(profiles.latitude),
      longitude: approximateCoordinate(profiles.longitude),
    },
  })));
});

// GET /api/cooks/:id — a single cook's full profile page.
router.get("/:id", async (req, res) => {
  const { data, error } = await req.supabase
    .from("cook_profiles")
    .select("*, profiles!inner(full_name, locality, state, district, pincode)")
    .eq("profiles.role", "cook")
    .eq("id", req.params.id)
    .single();

  if (error) return res.status(404).json({ error: "Cook not found" });
  const { data: reviews, error: reviewError } = await req.supabase.from("reviews")
    .select("id, food, comment, created_at")
    .eq("cook_id", data.id)
    .not("food", "is", null)
    .order("created_at", { ascending: false })
    .limit(20);
  if (reviewError) return res.status(500).json({ error: "Could not load reviews." });
  res.json({ ...data, reviews });
});

// PATCH /api/cooks/:id/capacity — cook updates how many portions they have free.
router.patch("/:id/capacity", async (req, res) => {
  if (req.viewerRole !== "cook" || req.viewerId !== req.params.id) return res.status(403).json({ error: "Only the listing owner can update capacity." });
  const { capacity_used, accepting_customers } = req.body;
  const { data, error } = await req.supabase
    .from("cook_profiles")
    .update({ capacity_used, accepting_customers })
    .eq("id", req.params.id)
    .select();

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

module.exports = router;
