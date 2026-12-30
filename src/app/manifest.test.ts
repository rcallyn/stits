import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("web app manifest", () => {
  const m = manifest();

  it("is installable as a standalone app starting at the root", () => {
    expect(m.name).toBeTruthy();
    expect(m.short_name).toBeTruthy();
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
  });

  it("uses valid hex colors for the splash screen and theme", () => {
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("only references icon routes that exist in the app directory", () => {
    expect(m.icons?.length).toBeGreaterThan(0);
    for (const icon of m.icons ?? []) {
      expect(icon.src.startsWith("/")).toBe(true);
      expect(icon.sizes).toMatch(/^\d+x\d+$/);
      expect(icon.type).toBe("image/png");
      const route = icon.src.slice(1); // "icon" -> src/app/icon.tsx
      const found = ["tsx", "ts", "png"].some((ext) =>
        existsSync(join(process.cwd(), "src", "app", `${route}.${ext}`))
      );
      expect(found, `no route for ${icon.src}`).toBe(true);
    }
  });
});
