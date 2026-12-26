/**
 * Browser origins allowed to call the API. CLIENT_URL may hold several
 * comma-separated origins (for example production and a Vercel preview).
 * The Vite dev origin is allowed only outside production.
 */
export function allowedOrigins(env = process.env) {
  const configured = String(env.CLIENT_URL || "").split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
  return env.NODE_ENV === "production" ? configured : [...configured, "http://localhost:5173"];
}
