import { describe, expect, it } from "vitest";
import {
  extractXhsLinks,
  isAllowedXhsImageUrl,
  isAllowedXhsPageUrl,
  replaceUndefinedOutsideStrings,
} from "../commands/xhs-import-service";

describe("xhs-import-service helpers", () => {
  it("validates Xiaohongshu page URLs by hostname", () => {
    expect(isAllowedXhsPageUrl("https://xhslink.com/a/abc123")).toBe(true);
    expect(isAllowedXhsPageUrl("https://www.xiaohongshu.com/explore/123")).toBe(true);
    expect(isAllowedXhsPageUrl("https://evil.com/?q=xhslink.com")).toBe(false);
    expect(isAllowedXhsPageUrl("https://notxiaohongshu.com/explore/123")).toBe(false);
    expect(isAllowedXhsPageUrl("file:///etc/passwd")).toBe(false);
  });

  it("validates Xiaohongshu image CDN URLs by hostname", () => {
    expect(isAllowedXhsImageUrl("https://sns-na-i1.xhscdn.com/abc")).toBe(true);
    expect(isAllowedXhsImageUrl("https://ci.xiaohongshu.com/abc")).toBe(true);
    expect(isAllowedXhsImageUrl("http://127.0.0.1:8080/internal.png")).toBe(false);
    expect(isAllowedXhsImageUrl("https://evil.com/xhscdn.com/a.jpg")).toBe(false);
  });

  it("extracts only valid Xiaohongshu links and deduplicates them", () => {
    const text =
      "看这个 https://xhslink.com/a/123，还有 https://evil.com/?next=xhslink.com/a/456 以及重复 https://xhslink.com/a/123。";
    expect(extractXhsLinks(text)).toEqual(["https://xhslink.com/a/123"]);
  });

  it("replaces undefined only outside JSON strings", () => {
    const input = '{"title":"hello undefined world","extra":undefined,"nested":{"a":undefined}}';
    expect(JSON.parse(replaceUndefinedOutsideStrings(input))).toEqual({
      title: "hello undefined world",
      extra: null,
      nested: { a: null },
    });
  });
});
