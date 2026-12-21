import { describe, expect, it } from "vitest";
import { slugifyEventTitle } from "./events";

describe("slugifyEventTitle", () => {
  it("turns a title into a lowercase dashed slug", () => {
    expect(slugifyEventTitle("3D Crash Course")).toBe("3d-crash-course");
    expect(slugifyEventTitle("  Café & AI — Day 2! ")).toBe("cafe-ai-day-2");
  });

  it("returns empty for titles with no letters or numbers", () => {
    expect(slugifyEventTitle("  –— ")).toBe("");
  });
});
