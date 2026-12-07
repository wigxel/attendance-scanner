/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    index: {
      list: FunctionReference<
        "query",
        "internal",
        { limit?: number },
        any,
        Name
      >;
      seatCounts: FunctionReference<"query", "internal", {}, any, Name>;
      setStatus: FunctionReference<
        "mutation",
        "internal",
        { id: string; status: "new" | "chatted" | "confirmed" | "skipped" },
        any,
        Name
      >;
      submit: FunctionReference<
        "mutation",
        "internal",
        {
          ageRange: "16-17" | "18-24" | "25-34" | "35+";
          blenderLevel: "none" | "basics" | "model";
          canInstall: boolean;
          city: string;
          email?: string;
          hasLaptop: boolean;
          mode: "physical" | "virtual";
          name: string;
          phone: string;
        },
        any,
        Name
      >;
    };
  };
