import { describe, expect, it } from "vitest";
import { config } from "@/proxy";

/**
 * The static-file exclusion in `config.matcher` decides whether a request
 * reaches Clerk's `auth.protect()`. Anything missing from that list is treated
 * as a protected route, so a signed-out visitor asking for the hero video gets
 * a 404 instead of the file.
 */
function reachesMiddleware(pathname: string) {
  return config.matcher
    .slice(0, 1)
    .some((pattern) => new RegExp(`^${pattern}$`).test(pathname));
}

describe("proxy matcher", () => {
  it("lets public media through without auth", () => {
    expect(
      reachesMiddleware("/images/course/fosa-product-animation.webm"),
    ).toBe(false);
    expect(reachesMiddleware("/images/course/fosa-product-animation.mp4")).toBe(
      false,
    );
    expect(reachesMiddleware("/images/course/success.lottie")).toBe(false);
    expect(reachesMiddleware("/images/course/fosa-fan-detail.jpg")).toBe(false);
  });

  it("still protects app routes", () => {
    expect(reachesMiddleware("/dashboard")).toBe(true);
    expect(reachesMiddleware("/account")).toBe(true);
  });
});
