// The server uses a service key. Verify the caller before reading private data.
module.exports = async function requireProfile(req, res, next) {
  res.set("Cache-Control", "private, no-store");
  const token = req.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) {
    res.set("WWW-Authenticate", 'Bearer realm="marketplace"');
    return res.status(401).json({ error: "Sign in to continue." });
  }

  try {
    const { data, error } = await req.supabase.auth.getUser(token);
    if (error || !data?.user?.id || data.user.is_anonymous) {
      res.set("WWW-Authenticate", 'Bearer realm="marketplace", error="invalid_token"');
      return res.status(401).json({ error: "Sign in again to continue." });
    }
    // Auth can issue a session before the signup form is complete.
    const { data: profile, error: lookupError } = await req.supabase
      .from("profiles").select("id, role").eq("id", data.user.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!profile) return res.status(403).json({ error: "Finish signing up to continue." });
    if (profile.role !== "customer" && profile.role !== "cook") {
      return res.status(403).json({ error: "This account cannot access the marketplace." });
    }
    req.viewerId = data.user.id;
    req.viewerRole = profile.role;
    req.participantColumn = profile.role === "customer" ? "customer_id" : "cook_id";
  } catch {
    return res.status(503).json({ error: "Could not verify your account. Try again." });
  }
  next();
};
