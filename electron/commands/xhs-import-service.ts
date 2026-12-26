import { getFolderById } from "../database";
import { detectExtensionFromBytes } from "../media";
import type { AppState, FolderRecord } from "../types";
import { buildCollectorImportDescription } from "./collector-import-metadata";
import { ensureBrowserCollectionFolder } from "./collector-server";
import type { GetWindow } from "./common";
import { importBytes, normalizeImportExtension, runPostImportPipeline } from "./import-service";

const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) " +
  "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

const BASE_HEADERS = {
  "User-Agent": MOBILE_UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "zh-CN,zh;q=0.9",
};

const STATE_RE = /__INITIAL_STATE__\s*=\s*(.*?)<\/script>/s;
const URL_RE = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g;
const TRAILING_PUNCT_RE = /[,.;:!?)\]}>"'，。；：！？、）】》」』”’]+$/;
const ORIGINAL_HOST = "https://sns-na-i1.xhscdn.com/";
const FETCH_TIMEOUT_MS = 25_000;
const NOTE_DELAY_MS = 800;
const MAX_IMAGE_DOWNLOAD_BYTES = 50 * 1024 * 1024;
const IMAGE_DOWNLOAD_CONCURRENCY = 3;

function isAllowedHostname(hostname: string, domains: readonly string[]): boolean {
  const normalized = hostname.toLowerCase();
  return domains.some((domain) => normalized === domain || normalized.endsWith(`.${domain}`));
}

export function isAllowedXhsPageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    return isAllowedHostname(parsed.hostname, ["xhslink.com", "xiaohongshu.com"]);
  } catch {
    return false;
  }
}

export function isAllowedXhsImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    return isAllowedHostname(parsed.hostname, ["xhscdn.com", "xiaohongshu.com"]);
  } catch {
    return false;
  }
}

export function replaceUndefinedOutsideStrings(rawJson: string): string {
  return rawJson.replace(/"(?:\\.|[^"\\])*"|\bundefined\b/g, (match) =>
    match === "undefined" ? "null" : match,
  );
}

export type XhsNoteStatus = "ok" | "partial" | "blocked" | "login" | "no_note" | "error";

export interface XhsNoteImportResult {
  shortUrl: string;
  status: XhsNoteStatus;
  title: string;
  imageCount: number;
  failedImageCount: number;
  reason?: string;
}

export interface XhsBatchImportResult {
  totalLinks: number;
  succeededNotes: number;
  failedNotes: number;
  importedImages: number;
  folderId: number;
  folderName: string;
  results: XhsNoteImportResult[];
}

interface XhsImageInfo {
  imageScene?: string;
  url?: string;
}

interface XhsImageEntry {
  fileId?: string;
  infoList?: XhsImageInfo[];
}

interface XhsNoteData {
  noteId?: string;
  title?: string;
  desc?: string;
  time?: number;
  user?: { nickname?: string };
  tagList?: Array<{ name?: string }>;
  imageList?: XhsImageEntry[];
}

export function extractXhsLinks(text: string): string[] {
  const links: string[] = [];
  const seen = new Set<string>();
  const matches = text.matchAll(URL_RE);
  for (const match of matches) {
    const cleaned = match[0].replace(TRAILING_PUNCT_RE, "");
    if (!isAllowedXhsPageUrl(cleaned)) {
      continue;
    }
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      links.push(cleaned);
    }
  }
  return links;
}

function getDisplayTitle(note: XhsNoteData): string {
  const title = note.title?.trim();
  if (title) return title;
  const desc = note.desc?.trim();
  if (desc) {
    const firstLine = desc.split(/\r?\n/)[0]?.trim() ?? "";
    if (firstLine && !firstLine.startsWith("#")) {
      return firstLine.slice(0, 80).trim() || "无题";
    }
    const topicMatch = desc.match(/#([^#\s]+?)\[话题\]#/);
    if (topicMatch?.[1]) {
      return topicMatch[1].trim() || "无题";
    }
  }
  return "无题";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveTargetFolder(state: AppState, folderId: number | null): FolderRecord {
  if (folderId !== null) {
    const folder = getFolderById(state.db, folderId);
    if (folder) return folder;
  }
  return ensureBrowserCollectionFolder(state);
}

async function fetchWithTimeout(url: string, headers: Record<string, string>): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      method: "GET",
      headers,
      redirect: "follow",
      credentials: "omit",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function buildImageCandidateUrls(image: XhsImageEntry): string[] {
  const candidates: string[] = [];
  if (image.fileId) {
    candidates.push(`${ORIGINAL_HOST}${image.fileId}`);
  }
  const infos = image.infoList ?? [];
  const h5Detail = infos.find((info) => info.imageScene === "H5_DTL" && info.url);
  if (h5Detail?.url) {
    candidates.push(h5Detail.url);
  }
  for (const info of infos) {
    if (info.url && !candidates.includes(info.url)) {
      candidates.push(info.url);
    }
  }
  return candidates;
}

async function readResponseBytesWithLimit(
  response: Response,
  maxBytes: number,
): Promise<Buffer | null> {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return null;
    }
  }

  if (!response.body) {
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.length > 0 && buffer.length <= maxBytes ? buffer : null;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (total === 0) {
    return null;
  }
  return Buffer.concat(chunks, total);
}

async function downloadFirstAvailableImage(
  candidates: string[],
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const headers = {
    ...BASE_HEADERS,
    Referer: "https://www.xiaohongshu.com/",
    Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
  };
  for (const url of candidates) {
    if (!isAllowedXhsImageUrl(url)) {
      continue;
    }
    try {
      const response = await fetchWithTimeout(url, headers);
      if (!response.ok) continue;
      if (response.url && !isAllowedXhsImageUrl(response.url)) {
        continue;
      }
      const bytes = await readResponseBytesWithLimit(response, MAX_IMAGE_DOWNLOAD_BYTES);
      if (!bytes) continue;
      return {
        bytes,
        contentType: response.headers.get("content-type") ?? "",
      };
    } catch {
      continue;
    }
  }
  return null;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let nextIndex = 0;

  const run = async (): Promise<void> => {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  };

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => run()));
  return results;
}

async function fetchNoteAnonymously(
  shortUrl: string,
): Promise<
  | { ok: true; finalUrl: string; note: XhsNoteData }
  | { ok: false; status: Exclude<XhsNoteStatus, "ok" | "partial">; reason: string }
> {
  let response: Response;
  try {
    response = await fetchWithTimeout(shortUrl, BASE_HEADERS);
  } catch (error) {
    return {
      ok: false,
      status: "error",
      reason: error instanceof Error ? error.message : "网络请求失败",
    };
  }

  const finalUrl = response.url || shortUrl;
  if (!isAllowedXhsPageUrl(finalUrl)) {
    return { ok: false, status: "error", reason: "重定向目标不在允许的小红书域名内" };
  }
  if (finalUrl.includes("/404/sec_")) {
    return { ok: false, status: "blocked", reason: "需在小红书 App 重新复制分享链接" };
  }
  if (finalUrl.includes("/login")) {
    return { ok: false, status: "login", reason: "需要登录才可访问" };
  }
  if (!response.ok) {
    return { ok: false, status: "error", reason: `HTTP ${response.status}` };
  }

  const html = await response.text();
  const stateMatch = html.match(STATE_RE);
  if (!stateMatch?.[1]) {
    return { ok: false, status: "no_note", reason: "未找到笔记数据" };
  }

  let parsed: { noteData?: { data?: { noteData?: XhsNoteData } } };
  try {
    const jsonText = replaceUndefinedOutsideStrings(stateMatch[1].trim());
    parsed = JSON.parse(jsonText) as { noteData?: { data?: { noteData?: XhsNoteData } } };
  } catch {
    return { ok: false, status: "no_note", reason: "笔记数据解析失败" };
  }

  const note = parsed.noteData?.data?.noteData;
  if (!note || typeof note !== "object") {
    return { ok: false, status: "no_note", reason: "笔记已失效或受限" };
  }

  return { ok: true, finalUrl, note };
}

export async function importXhsLinks(
  state: AppState,
  getWindow: GetWindow,
  rawText: string,
  requestedFolderId: number | null,
): Promise<XhsBatchImportResult> {
  const links = extractXhsLinks(rawText);
  const folder = resolveTargetFolder(state, requestedFolderId);

  if (links.length === 0) {
    return {
      totalLinks: 0,
      succeededNotes: 0,
      failedNotes: 0,
      importedImages: 0,
      folderId: folder.id,
      folderName: folder.name,
      results: [],
    };
  }

  const results: XhsNoteImportResult[] = [];
  let importedImages = 0;
  let succeededNotes = 0;
  let failedNotes = 0;

  for (let i = 0; i < links.length; i++) {
    const shortUrl = links[i];
    if (i > 0) {
      await sleep(NOTE_DELAY_MS);
    }

    const fetched = await fetchNoteAnonymously(shortUrl);
    if (!fetched.ok) {
      failedNotes += 1;
      results.push({
        shortUrl,
        status: fetched.status,
        title: "",
        imageCount: 0,
        failedImageCount: 0,
        reason: fetched.reason,
      });
      continue;
    }

    const { note, finalUrl } = fetched;
    const title = getDisplayTitle(note);
    const images = note.imageList ?? [];
    const tags = (note.tagList ?? [])
      .map((item) => item.name?.trim() ?? "")
      .filter((name, idx, list) => Boolean(name) && list.indexOf(name) === idx);

    const metadata = {
      title,
      description: note.desc?.trim() ?? "",
      author: note.user?.nickname?.trim() ?? "",
      provider: "xiaohongshu",
      canonicalUrl: finalUrl,
      publishedAt: note.time ? new Date(note.time).toISOString() : undefined,
      tags,
    };

    const description = buildCollectorImportDescription(metadata, shortUrl);
    let noteImported = 0;
    let noteFailed = 0;

    const downloadedImages = await mapWithConcurrency(
      images,
      IMAGE_DOWNLOAD_CONCURRENCY,
      async (image) => {
        const candidates = buildImageCandidateUrls(image);
        if (candidates.length === 0) {
          return null;
        }
        return downloadFirstAvailableImage(candidates);
      },
    );

    for (const downloaded of downloadedImages) {
      if (!downloaded) {
        noteFailed += 1;
        continue;
      }

      try {
        const file = await importBytes(state, {
          bytes: downloaded.bytes,
          folderId: folder.id,
          fallbackExt: normalizeImportExtension(
            detectExtensionFromBytes(downloaded.bytes, downloaded.contentType) ?? "jpg",
          ),
          namePrefix: "xhs",
          sourceUrl: shortUrl,
          description,
        });
        runPostImportPipeline(state, getWindow(), file, { source: "collector" });
        noteImported += 1;
        importedImages += 1;
      } catch {
        noteFailed += 1;
      }
    }

    const status: XhsNoteStatus = noteImported === 0 ? "error" : noteFailed > 0 ? "partial" : "ok";
    if (noteImported > 0) {
      succeededNotes += 1;
    } else {
      failedNotes += 1;
    }

    results.push({
      shortUrl,
      status,
      title,
      imageCount: noteImported,
      failedImageCount: noteFailed,
      reason: noteImported === 0 ? "未下载到可用图片" : undefined,
    });
  }

  return {
    totalLinks: links.length,
    succeededNotes,
    failedNotes,
    importedImages,
    folderId: folder.id,
    folderName: folder.name,
    results,
  };
}
