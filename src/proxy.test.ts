import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { createSessionCookieValue, SESSION_COOKIE_NAME } from "@/lib/session";
import { DEMO_COOKIE_NAME } from "@/lib/demo/demoMode";

function req(path: string, cookies: Record<string, string> = {}): NextRequest {
  const cookie = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
  return new NextRequest(`https://stits.test${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

async function sessionCookie() {
  return { [SESSION_COOKIE_NAME]: await createSessionCookieValue("123e4567-e89b-12d3-a456-426614174000", 1) };
}

describe("proxy", () => {
  it("redirects unauthenticated page requests to /login", async () => {
    const res = await proxy(req("/todos?x=1"));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.search).toBe("");
  });

  it("returns 401 JSON for unauthenticated API requests", async () => {
    const res = await proxy(req("/api/todos"));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("rejects a forged session cookie", async () => {
    const res = await proxy(req("/api/todos", { [SESSION_COOKIE_NAME]: "forged.value" }));
    expect(res.status).toBe(401);
  });

  it("lets a validly signed session through", async () => {
    const res = await proxy(req("/api/todos", await sessionCookie()));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it.each(["/login", "/signup", "/offline", "/demo", "/api/login", "/api/verify-2fa", "/api/signup", "/api/cron/daily-digest"])(
    "lets public path %s through without a session",
    async (path) => {
      const res = await proxy(req(path));
      expect(res.status).toBe(200);
    }
  );

  it("lets demo visitors load pages but not API routes", async () => {
    const demo = { [DEMO_COOKIE_NAME]: "1" };
    expect((await proxy(req("/", demo))).status).toBe(200);
    expect((await proxy(req("/api/todos", demo))).status).toBe(401);
  });

  it("ignores demo cookies with any value other than 1", async () => {
    const res = await proxy(req("/", { [DEMO_COOKIE_NAME]: "0" }));
    expect(res.status).toBe(307);
  });

  it("ends demo mode when a demo visitor opens the login page", async () => {
    const res = await proxy(req("/login", { [DEMO_COOKIE_NAME]: "1" }));
    expect(res.status).toBe(307);
    expect(res.headers.get("set-cookie")).toContain(`${DEMO_COOKIE_NAME}=;`);
  });

  it("sets a nonce-based CSP on every kind of response", async () => {
    const responses = [
      await proxy(req("/login")),
      await proxy(req("/api/todos")),
      await proxy(req("/todos")),
      await proxy(req("/", await sessionCookie())),
    ];
    for (const res of responses) {
      const csp = res.headers.get("content-security-policy")!;
      expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
      const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src"))!;
      expect(scriptSrc).not.toContain("'unsafe-inline'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("object-src 'none'");
    }
  });

  it("uses a fresh nonce per request", async () => {
    const nonceOf = async () =>
      (await proxy(req("/login"))).headers.get("content-security-policy")!.match(/nonce-([^']+)/)![1];
    expect(await nonceOf()).not.toBe(await nonceOf());
  });
});
