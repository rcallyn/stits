import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";
import { DEMO_COOKIE_NAME } from "@/lib/demo/demoMode";

describe("GET /demo", () => {
  it("redirects to the dashboard and sets the demo cookie", () => {
    const res = GET(new NextRequest("https://stits.test/demo?x=1"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://stits.test/");
    const cookie = res.cookies.get(DEMO_COOKIE_NAME);
    expect(cookie?.value).toBe("1");
    expect(cookie?.path).toBe("/");
    expect(cookie?.sameSite).toBe("lax");
  });

  it("does not mark the cookie secure outside production", () => {
    const res = GET(new NextRequest("https://stits.test/demo"));
    expect(res.cookies.get(DEMO_COOKIE_NAME)?.secure).toBeFalsy();
  });
});
