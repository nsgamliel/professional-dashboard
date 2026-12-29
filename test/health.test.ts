import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";

it("answers the health check", async () => {
  const res = await exports.default.fetch("http://localhost/api/health");
  expect(await res.json()).toEqual({ ok: true });
});
