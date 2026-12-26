import test from "node:test";
import assert from "node:assert/strict";
import { allowedOrigins } from "../utils/origins.js";

test("production allows only configured origins (comma separated, trailing slash trimmed)", () => {
  assert.deepEqual(allowedOrigins({ NODE_ENV: "production", CLIENT_URL: "https://a.app/, https://b.app" }), ["https://a.app", "https://b.app"]);
  assert.deepEqual(allowedOrigins({ NODE_ENV: "production" }), []);
});
test("development also allows the Vite dev server", () => {
  assert.deepEqual(allowedOrigins({ NODE_ENV: "development", CLIENT_URL: "https://a.app" }), ["https://a.app", "http://localhost:5173"]);
});
