import { describe, expect, it } from "vitest";
import {
  extractSupportedLinks,
  extractXhsLinks,
  isAllowedBiliImageUrl,
  isAllowedBiliPageUrl,
  isAllowedXhsImageUrl,
  isAllowedXhsPageUrl,
  normalizeBiliImageUrl,
  parseBiliOpusStateFromHtml,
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

  it("validates Bilibili opus page and image URLs by hostname", () => {
    expect(isAllowedBiliPageUrl("https://b23.tv/Zfnkqh3")).toBe(true);
    expect(isAllowedBiliPageUrl("https://www.bilibili.com/opus/1286119972453482503")).toBe(true);
    expect(isAllowedBiliPageUrl("https://m.bilibili.com/opus/1286119972453482503")).toBe(true);
    expect(isAllowedBiliPageUrl("https://www.bilibili.com/video/BV1xx411c7mD")).toBe(false);
    expect(isAllowedBiliPageUrl("https://evil.com/?q=b23.tv")).toBe(false);

    expect(isAllowedBiliImageUrl("https://i0.hdslb.com/bfs/album/demo.jpg")).toBe(true);
    expect(isAllowedBiliImageUrl("https://evil.com/hdslb.com/demo.jpg")).toBe(false);
    expect(normalizeBiliImageUrl("//i0.hdslb.com/bfs/album/demo.jpg")).toBe(
      "https://i0.hdslb.com/bfs/album/demo.jpg",
    );
  });

  it("extracts both Xiaohongshu and Bilibili opus links", () => {
    const text =
      "小红书 https://xhslink.com/a/123 和 B站 https://b23.tv/Zfnkqh3 以及 https://www.bilibili.com/opus/12345，忽略视频 https://www.bilibili.com/video/BV1xx411c7mD";
    expect(extractSupportedLinks(text)).toEqual([
      "https://xhslink.com/a/123",
      "https://b23.tv/Zfnkqh3",
      "https://www.bilibili.com/opus/12345",
    ]);
  });

  it("parses Bilibili opus __INITIAL_STATE__ from HTML", () => {
    const state = {
      detail: {
        id_str: "1286119972453482503",
        modules: [
          { module_type: "MODULE_TYPE_TITLE", module_title: { text: "测试标题" } },
          {
            module_type: "MODULE_TYPE_AUTHOR",
            module_author: { name: "测试作者", pub_ts: 1700000000 },
          },
          {
            module_type: "MODULE_TYPE_CONTENT",
            module_content: {
              paragraphs: [
                {
                  para_type: 1,
                  text: { nodes: [{ word: { words: "正文内容" } }, { word: null }] },
                },
                {
                  para_type: 2,
                  pic: {
                    pics: [
                      { url: "//i0.hdslb.com/bfs/album/a.jpg" },
                      { url: "https://i0.hdslb.com/bfs/album/a.jpg" },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    };
    const html = `<script>window.__INITIAL_STATE__=${JSON.stringify(state)};(function(){})();</script>`;
    expect(parseBiliOpusStateFromHtml(html)).toEqual({
      title: "测试标题",
      author: "测试作者",
      description: "正文内容",
      publishedAt: new Date(1700000000 * 1000).toISOString(),
      imageUrls: ["https://i0.hdslb.com/bfs/album/a.jpg"],
    });
  });
});
