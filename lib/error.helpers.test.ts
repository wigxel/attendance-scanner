import { describe, expect, it } from "vitest";
import { dropNetworkNoiseExceptions } from "./error.helpers";

const exception = (values: string[]) => ({
  uuid: "u1",
  event: "$exception",
  properties: {
    $exception_list: values.map((value) => ({ type: "TypeError", value })),
  },
});

const otherEvent = { uuid: "u1", event: "$pageview", properties: {} };

describe("dropNetworkNoiseExceptions", () => {
  it("drops exceptions where every value is a browser network failure", () => {
    expect(
      dropNetworkNoiseExceptions(exception(["Failed to fetch"])),
    ).toBeNull();
    expect(dropNetworkNoiseExceptions(exception(["Load failed"]))).toBeNull();
    expect(
      dropNetworkNoiseExceptions(
        exception(["NetworkError when attempting to fetch resource."]),
      ),
    ).toBeNull();
  });

  it("keeps exceptions that include a real error", () => {
    expect(
      dropNetworkNoiseExceptions(
        exception(["Failed to fetch", "param is not iterable"]),
      ),
    ).toMatchObject({ event: "$exception" });
  });

  it("keeps non-network exceptions and non-exception events", () => {
    expect(
      dropNetworkNoiseExceptions(exception(["param is not iterable"])),
    ).toMatchObject({
      event: "$exception",
    });
    expect(dropNetworkNoiseExceptions(otherEvent)).toMatchObject({
      event: "$pageview",
    });
    expect(dropNetworkNoiseExceptions(null)).toBeNull();
  });

  it("keeps exceptions with an empty or missing frame list", () => {
    expect(
      dropNetworkNoiseExceptions({
        uuid: "u1",
        event: "$exception",
        properties: {},
      }),
    ).toMatchObject({ event: "$exception" });
  });

  it("drops cross-origin-masked exceptions that carry no stack frames", () => {
    expect(dropNetworkNoiseExceptions(exception(["Script error."]))).toBeNull();
    expect(
      dropNetworkNoiseExceptions(
        exception(["Permission denied to access object"]),
      ),
    ).toBeNull();
  });

  it("keeps masked-looking exceptions that do have stack frames", () => {
    const withFrames = {
      uuid: "u1",
      event: "$exception",
      properties: {
        $exception_list: [
          {
            type: "Error",
            value: "Script error.",
            stack: { frames: [{ filename: "app.js" }] },
          },
        ],
      },
    };
    expect(dropNetworkNoiseExceptions(withFrames)).toMatchObject({
      event: "$exception",
    });
  });
});
