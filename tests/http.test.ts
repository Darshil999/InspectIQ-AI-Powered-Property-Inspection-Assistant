import { describe, expect, it } from "vitest";
import { boundedRequest, errorResponse, readJson, requireSameOrigin } from "../src/lib/server/http";

describe("local mutation origin protection", () => {
  it("accepts the real browser host when Next normalizes the internal URL", () => {
    expect(
      requireSameOrigin(
        new Request("http://localhost:3000/api/import", {
          headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" },
        }),
      ),
    ).toBeNull();
  });
  it("rejects cross-origin requests", () => {
    expect(
      requireSameOrigin(
        new Request("http://localhost:3000/api/import", {
          headers: { host: "127.0.0.1:3000", origin: "https://unrelated.invalid" },
        }),
      )?.status,
    ).toBe(403);
  });
  it("rejects a missing origin on a mutation", () => {
    expect(requireSameOrigin(new Request("http://localhost:3000/api/import"))?.status).toBe(403);
  });
});

describe("bounded request bodies and stable storage failures", () => {
  it("enforces the actual streamed byte limit without a Content-Length header", async () => {
    const request = new Request("http://localhost/api/observations", {
      method: "POST",
      body: "x".repeat(65),
    });
    expect(request.headers.has("content-length")).toBe(false);
    await expect(boundedRequest(request, 64)).rejects.toMatchObject({ status: 413 });
  });
  it("rejects oversized declared bodies before reading them", async () => {
    await expect(
      boundedRequest(
        new Request("http://localhost/api/photos", {
          method: "POST",
          headers: { "content-length": "1000" },
          body: "x",
        }),
        64,
      ),
    ).rejects.toMatchObject({ status: 413 });
  });
  it("returns a useful error for malformed JSON", async () => {
    await expect(
      readJson(new Request("http://localhost/api/observations", { method: "POST", body: "{" })),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("recognizes the globally shared queue's errors across route module instances", async () => {
    const conflict = Object.assign(new Error("Reload saved data"), {
      code: "INSPECTIQ_REVISION_CONFLICT",
    });
    const unavailable = Object.assign(new Error("Cannot save to local disk"), {
      code: "INSPECTIQ_STORAGE_ERROR",
    });
    expect(errorResponse(conflict).status).toBe(409);
    expect(errorResponse(unavailable).status).toBe(503);
    expect(await errorResponse(new Error("PRIVATE INTERNAL DETAILS")).json()).not.toHaveProperty(
      "stack",
    );
    expect(
      JSON.stringify(await errorResponse(new Error("PRIVATE INTERNAL DETAILS")).json()),
    ).not.toContain("PRIVATE");
  });
});
