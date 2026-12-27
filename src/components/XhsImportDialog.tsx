import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Select, SelectContent, SelectItem } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { importXhsLinks } from "@/services/desktop/files";
import type { DesktopCommandResult } from "@/shared/desktop-command-contracts";
import type { FolderNode } from "@/stores/fileTypes";
import { useFolderStore } from "@/stores/folderStore";
import { useLibraryQueryStore } from "@/stores/libraryQueryStore";
import { useSmartCollectionStore } from "@/stores/smartCollectionStore";

function flattenFolders(nodes: FolderNode[], prefix = ""): Array<{ id: number; name: string }> {
  const result: Array<{ id: number; name: string }> = [];
  for (const node of nodes) {
    const label = prefix ? `${prefix} / ${node.name}` : node.name;
    result.push({ id: node.id, name: label });
    if (node.children?.length) {
      result.push(...flattenFolders(node.children, label));
    }
  }
  return result;
}

interface XhsImportDialogProps {
  open: boolean;
  onClose: () => void;
}

const URL_RE = /https?:\/\/[^\s\u3000]+/g;
const TRAILING_PUNCT_RE = /[,.;:!?)\]}>"'，。；：！？、）】》」』”’]+$/;

function countDetectedLinks(text: string): number {
  const seen = new Set<string>();
  for (const match of text.matchAll(URL_RE)) {
    const cleaned = match[0].replace(TRAILING_PUNCT_RE, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        continue;
      }
      const host = parsed.hostname.toLowerCase();
      const isXhs =
        host === "xhslink.com" ||
        host.endsWith(".xhslink.com") ||
        host === "xiaohongshu.com" ||
        host.endsWith(".xiaohongshu.com");
      const isBili =
        host === "b23.tv" ||
        host.endsWith(".b23.tv") ||
        ((host === "bilibili.com" || host.endsWith(".bilibili.com")) &&
          parsed.pathname.startsWith("/opus/"));
      if (isXhs || isBili) {
        seen.add(cleaned);
      }
    } catch {
      continue;
    }
  }
  return seen.size;
}

export default function XhsImportDialog({ open, onClose }: XhsImportDialogProps) {
  const folders = useFolderStore((state) => state.folders);
  const loadFolders = useFolderStore((state) => state.loadFolders);
  const runCurrentQuery = useLibraryQueryStore((state) => state.runCurrentQuery);
  const loadSmartStats = useSmartCollectionStore((state) => state.loadStats);

  const flatFolders = useMemo(() => flattenFolders(folders), [folders]);
  const [text, setText] = useState("");
  const [targetFolderValue, setTargetFolderValue] = useState<string>(() => {
    const first = flattenFolders(folders)[0];
    return first ? String(first.id) : "";
  });
  const [isImporting, setIsImporting] = useState(false);
  const [result, setResult] = useState<DesktopCommandResult<"import_xhs_links"> | null>(null);

  const detectedCount = useMemo(() => countDetectedLinks(text), [text]);

  const effectiveFolderValue =
    targetFolderValue || (flatFolders[0] ? String(flatFolders[0].id) : "");

  const selectedFolderLabel = useMemo(() => {
    const found = flatFolders.find((item) => String(item.id) === effectiveFolderValue);
    return found?.name ?? "请选择文件夹";
  }, [effectiveFolderValue, flatFolders]);

  const handleClose = () => {
    if (isImporting) return;
    onClose();
  };

  const handleImport = async () => {
    if (detectedCount === 0 || isImporting) return;
    setIsImporting(true);
    setResult(null);
    try {
      const folderId = effectiveFolderValue ? Number(effectiveFolderValue) : null;
      const summary = await importXhsLinks(text, folderId);
      setResult(summary);
      await Promise.all([loadFolders(), loadSmartStats(), runCurrentQuery()]);
      if (summary.importedImages > 0) {
        toast.success(
          `已导入 ${summary.importedImages} 张图片（${summary.succeededNotes}/${summary.totalLinks} 篇成功）`,
        );
      } else {
        toast.error("未导入任何图片，请查看结果详情");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导入失败");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && handleClose()}>
      <DialogContent className="w-[34rem] max-w-[92vw] border-black/[0.06] bg-[var(--app-surface)] dark:border-white/[0.08]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold">
            <Link2 className="h-4 w-4 text-gray-500" />
            从链接导入
          </DialogTitle>
          <DialogDescription className="text-[12px] text-gray-500 dark:text-gray-400">
            粘贴小红书或哔哩哔哩图文动态链接，匿名抓取原图，不使用账号或 Cookie。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3.5 pt-1">
          <div className="flex flex-col gap-1.5">
            <Textarea
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                if (result) setResult(null);
              }}
              placeholder="粘贴一行或多行分享链接，例如：https://xhslink.com/o/xxxxxx 或 https://b23.tv/xxxxxx"
              rows={6}
              disabled={isImporting}
              className="resize-none text-[13px] leading-5"
            />
            <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
              <span>已识别 {detectedCount} 条链接</span>
              {text ? (
                <button
                  type="button"
                  onClick={() => {
                    setText("");
                    setResult(null);
                  }}
                  disabled={isImporting}
                  className="hover:text-gray-800 dark:hover:text-gray-200"
                >
                  清空
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-gray-600 dark:text-gray-400">保存到</span>
            <Select
              value={effectiveFolderValue}
              displayValue={selectedFolderLabel}
              onValueChange={setTargetFolderValue}
              className="w-56"
              triggerClassName="h-8 rounded-lg border-transparent bg-black/[0.04] text-[13px] dark:bg-white/[0.06]"
            >
              <SelectContent>
                {flatFolders.map((folder) => (
                  <SelectItem key={folder.id} value={String(folder.id)}>
                    {folder.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {result ? (
            <div className="max-h-48 overflow-y-auto rounded-xl bg-black/[0.03] p-2.5 text-[12px] dark:bg-white/[0.04]">
              <div className="mb-2 flex items-center justify-between px-1 text-gray-600 dark:text-gray-300">
                <span>
                  成功 {result.succeededNotes} 篇 · 失败 {result.failedNotes} 篇
                </span>
                <span className="tabular-nums">共 {result.importedImages} 张</span>
              </div>
              <div className="flex flex-col gap-1">
                {result.results.map((item, idx) => (
                  <div
                    key={`${item.shortUrl}-${idx}`}
                    className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                  >
                    {item.status === "ok" || item.status === "partial" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 flex-shrink-0 text-amber-500" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-gray-800 dark:text-gray-200">
                      {item.title || `链接 #${idx + 1}`}
                    </span>
                    <span className="flex-shrink-0 text-[11px] text-gray-500 dark:text-gray-400">
                      {item.imageCount > 0 ? `${item.imageCount} 张` : item.reason || "失败"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={handleClose} disabled={isImporting}>
              关闭
            </Button>
            <Button
              onClick={() => void handleImport()}
              disabled={detectedCount === 0 || isImporting}
            >
              {isImporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  导入中...
                </>
              ) : (
                `开始导入${detectedCount > 0 ? ` (${detectedCount})` : ""}`
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
