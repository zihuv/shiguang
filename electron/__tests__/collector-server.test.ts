import { describe, expect, it } from "vitest";
import { isAllowedCollectorOrigin } from "../commands/collector-server";

describe("isAllowedCollectorOrigin", () => {
  it("allows requests without an Origin header", () => {
    expect(isAllowedCollectorOrigin(undefined)).toBe(true);
  });

  it("allows browser extension origins", () => {
    expect(isAllowedCollectorOrigin("chrome-extension://abcdefghijklmnop")).toBe(true);
    expect(isAllowedCollectorOrigin("edge-extension://abcdefghijklmnop")).toBe(true);
    expect(isAllowedCollectorOrigin("moz-extension://12345678-1234-1234-1234-1234567890ab")).toBe(
      true,
    );
  });

  it("allows localhost origins", () => {
    expect(isAllowedCollectorOrigin("http://127.0.0.1:5173")).toBe(true);
    expect(isAllowedCollectorOrigin("http://localhost:3000")).toBe(true);
  });

  it("rejects arbitrary external web origins", () => {
    expect(isAllowedCollectorOrigin("https://evil.example.com")).toBe(false);
    expect(isAllowedCollectorOrigin("https://127.0.0.1.evil.com")).toBe(false);
    expect(isAllowedCollectorOrigin("not-a-url")).toBe(false);
  });
});
