// @vitest-environment jsdom

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useApplicationsClosed } from "./seats-left";

/**
 * The application deadline (2026-12-15) is already in the past when this runs.
 * The deadline check used to run at module/initializer level with Date.now(),
 * so the prerendered HTML (built before the deadline) still showed the apply
 * form while the client unmounted it on hydration — React error #418.
 *
 * Contract: the first render must report false (matching the prerendered
 * HTML); only the post-mount re-render may flip to true.
 */
describe("useApplicationsClosed with a deadline in the past", () => {
  it("renders false first, then true after mount", () => {
    const values: boolean[] = [];

    function Probe() {
      values.push(useApplicationsClosed());
      return null;
    }

    render(<Probe />);

    expect(values).toEqual([false, true]);
  });
});
