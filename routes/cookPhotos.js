const express = require("express");
const router = express.Router({ mergeParams: true });
const bucketName = "cook-listing-photos";
const photoName = /^(food|kitchen)-[1-4]\.jpg$/;
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const maxPhotoSize = 2 * 1024 * 1024;

async function verifyCook(req, res, next) {
  if (!idPattern.test(req.params.id)) return res.status(404).json({ error: "Cook not found." });
  try {
    if (req.method !== "GET") {
      const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token) return res.status(401).json({ error: "Sign in to manage photos." });
      const { data, error } = await req.supabase.auth.getUser(token);
      if (error || !data?.user) return res.status(401).json({ error: "Sign in to manage photos." });
      if (data.user.id !== req.params.id) return res.status(403).json({ error: "You can only manage your own photos." });
    }
    const { data, error } = await req.supabase.from("cook_profiles").select("id").eq("id", req.params.id).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Cook listing not found." });
    next();
  } catch {
    res.status(500).json({ error: "We couldn’t check the cook listing." });
  }
}

router.use(verifyCook);

router.get("/", async (req, res) => {
  const bucket = req.supabase.storage.from(bucketName);
  const { data, error } = await bucket.list(req.params.id, { limit: 8, sortBy: { column: "name", order: "asc" } });
  if (error) return res.status(500).json({ error: "We couldn’t load the photos." });
  const paths = data.filter(({ name }) => photoName.test(name)).map(({ name }) => `${req.params.id}/${name}`);
  if (paths.length === 0) return res.json([]);
  const { data: photos, error: signError } = await bucket.createSignedUrls(paths, 600);
  if (signError || photos.some(({ signedUrl }) => !signedUrl)) {
    return res.status(500).json({ error: "We couldn’t load the photos." });
  }
  res.set("Cache-Control", "no-store").json(photos.map(({ path, signedUrl }) => ({
    name: path.split("/").pop(),
    url: signedUrl,
  })));
});

router.post("/:name", express.raw({ type: "image/jpeg", limit: maxPhotoSize }), async (req, res) => {
  const { id, name } = req.params;
  const body = req.body;
  if (!photoName.test(name) || !Buffer.isBuffer(body) || body.length < 4
    || body[0] !== 0xff || body[1] !== 0xd8 || body.at(-2) !== 0xff || body.at(-1) !== 0xd9) {
    return res.status(400).json({ error: "Choose a valid photo." });
  }
  const { error } = await req.supabase.storage.from(bucketName)
    .upload(`${id}/${name}`, body, { contentType: "image/jpeg", cacheControl: "0", upsert: false });
  if (String(error?.statusCode) === "409") {
    return res.status(409).json({ error: "Another photo was added here. Refresh the gallery before retrying." });
  }
  if (error) return res.status(500).json({ error: "We couldn’t upload the photo." });
  res.status(201).json({ name });
});

router.delete("/:name", async (req, res) => {
  const { id, name } = req.params;
  if (!photoName.test(name)) return res.status(404).json({ error: "Photo not found." });
  const { error } = await req.supabase.storage.from(bucketName).remove([`${id}/${name}`]);
  if (error) return res.status(500).json({ error: "We couldn’t remove the photo." });
  res.sendStatus(204);
});

router.use((error, _req, res, next) => {
  if (error.type === "entity.too.large") return res.status(413).json({ error: "Choose a photo smaller than 2 MB." });
  next(error);
});

module.exports = router;
