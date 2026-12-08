import { afterEach, describe, expect, it, vi } from "vitest";
import offlineAssets from "@/data/offline-assets.json";
import { setupOffline } from "@/lib/pwa";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function phone(hostname: string) {
  const frame: Record<string, unknown> = { location: { hostname, search: "" } };
  frame['self'] = frame;
  frame['top'] = frame;
  vi.stubGlobal("window", frame);
  vi.stubGlobal("location", { pathname: "/" });
}

describe("complete phone offline preparation", () => {
  it("includes quote fonts and stationery without downloading specification PDFs", () => {
    expect(offlineAssets).toContain("/__l5e/assets-v1/7c2f8a7f-ebb0-4b72-b2ad-e44f0d936f1c/fonts--cairo-ar.woff2");
    expect(offlineAssets).toContain("/__l5e/assets-v1/6d69586a-2910-47fb-8e6e-b279e0c1c9cb/fonts--cairo-la.woff2");
    expect(offlineAssets).toContain("/__l5e/assets-v1/046663ff-f418-47c4-889c-84e53354e484/quote-header.jpg");
    expect(offlineAssets).toContain("/__l5e/assets-v1/fb8f600a-46ab-4dd3-a139-63671ec25594/quote-qr.jpg");
    expect(offlineAssets.some((url) => url.endsWith(".pdf"))).toBe(false);
  });

  it("saves the start page before reporting the installed phone ready", async () => {
    vi.stubEnv("PROD", true);
    phone("rafal.example.com");
    const pages = new Set<string>();
    const cache = {
      match: vi.fn(async (path: string) => pages.has(path) ? new Response("saved page") : undefined),
      add: vi.fn(async (path: string) => { pages.add(path); }),
    };
    const register = vi.fn(async () => ({ scope: "https://rafal.example.com/" }));
    const persist = vi.fn(async () => true);
    vi.stubGlobal("navigator", { serviceWorker: { register, ready: Promise.resolve({}) }, storage: { persist } });
    vi.stubGlobal("caches", { open: vi.fn(async () => cache) });
    expect(await setupOffline()).toBe(true);
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    expect(pages.has("/")).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });

  it("does not report ready when saving the phone start page fails", async () => {
    vi.stubEnv("PROD", true);
    phone("rafal.example.com");
    vi.stubGlobal("navigator", { serviceWorker: { register: vi.fn(async () => ({ scope: "https://rafal.example.com/" })), ready: Promise.resolve({}) } });
    vi.stubGlobal("caches", { open: vi.fn(async () => ({ match: vi.fn(async () => undefined), add: vi.fn(async () => { throw new Error("offline"); }) })) });
    await expect(setupOffline()).rejects.toThrow("offline");
  });

  it("never registers an offline worker in the Lovable phone preview", async () => {
    vi.stubEnv("PROD", true);
    phone("id-preview--ad2b104c-ee53-46b6-8c56-d20a74d93b72.lovable.app");
    const register = vi.fn();
    const unregister = vi.fn(async () => true);
    vi.stubGlobal("navigator", { serviceWorker: { register, getRegistrations: vi.fn(async () => [{ active: { scriptURL: "https://id-preview--ad2b104c-ee53-46b6-8c56-d20a74d93b72.lovable.app/sw.js" }, unregister }]) } });
    expect(await setupOffline()).toBeUndefined();
    expect(register).not.toHaveBeenCalled();
    expect(unregister).toHaveBeenCalledOnce();
  });
});