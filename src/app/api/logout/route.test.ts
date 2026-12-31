import { describe, expect, it } from "vitest";
import { POST } from "./route";
import { SESSION_COOKIE_NAME } from "@/lib/session";

describe("POST /api/logout", () => {
  it("responds ok and expires the session cookie", async () => {
    const res = await POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    const cookie = res.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.value).toBe("");
    expect(cookie?.expires).toEqual(new Date(0));
  });

  it("does not touch the pending 2FA or other cookies", async () => {
    const res = await POST();
    expect(res.cookies.getAll().map((c) => c.name)).toEqual([SESSION_COOKIE_NAME]);
  });
});
