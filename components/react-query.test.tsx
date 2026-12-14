import { afterEach, describe, expect, it, vi } from "vitest";
import { localStoragePersister } from "./react-query";

const blocked = () => {
  throw new Error("Permission denied to access object");
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("localStoragePersister", () => {
  it("does not throw when localStorage is blocked", async () => {
    vi.stubGlobal("localStorage", {
      setItem: blocked,
      getItem: blocked,
      removeItem: blocked,
    });

    await expect(
      localStoragePersister.persistClient({ clientState: {} } as never),
    ).resolves.toBeUndefined();
    await expect(
      localStoragePersister.restoreClient(),
    ).resolves.toBeUndefined();
    await expect(localStoragePersister.removeClient()).resolves.toBeUndefined();
  });

  it("still round-trips when storage works", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });

    await localStoragePersister.persistClient({ clientState: {} } as never);
    expect(await localStoragePersister.restoreClient()).toMatchObject({
      clientState: {},
    });
  });
});
