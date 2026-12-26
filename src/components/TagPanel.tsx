import { useMemo, useState } from "react";
import { FolderPlus, Pencil, Plus, Search, Tag as TagIcon, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { TAG_COLORS, filterTagTree } from "@/components/tag-panel/tagTreeUtils";
import { appPanelClass, appPanelHeaderClass, appPanelMetaClass } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { useFilterStore } from "@/stores/filterStore";
import { useFolderStore } from "@/stores/folderStore";
import { useLibraryQueryStore } from "@/stores/libraryQueryStore";
import { useNavigationStore } from "@/stores/navigationStore";
import { collectTagIds, flattenTagTree, type Tag, useTagStore } from "@/stores/tagStore";

function TagChip({
  tag,
  onOpenFiles,
  onEdit,
  onAddChild,
  onDelete,
}: {
  tag: Tag;
  onOpenFiles: (tag: Tag) => void;
  onEdit: (tag: Tag) => void;
  onAddChild: (tag: Tag) => void;
  onDelete: (tag: Tag) => void;
}) {
  return (
    <div
      className={cn(
        "group relative inline-flex h-8 max-w-full items-center gap-2 rounded-lg bg-black/[0.04] pl-2.5 pr-2 text-[13px] text-gray-800 transition-colors",
        "hover:bg-black/[0.075] dark:bg-white/[0.06] dark:text-gray-200 dark:hover:bg-white/[0.1]",
      )}
    >
      <button
        type="button"
        onClick={() => onOpenFiles(tag)}
        className="flex min-w-0 items-center gap-2 text-left"
        title={`查看「${tag.name}」的素材`}
      >
        <span
          className="size-2.5 flex-shrink-0 rounded-full"
          style={{ backgroundColor: tag.color }}
        />
        <span className="truncate font-medium">{tag.name}</span>
        {tag.count > 0 ? (
          <span className="rounded bg-black/[0.06] px-1.5 py-0.5 text-[10px] font-medium tabular-nums leading-none text-gray-500 dark:bg-white/[0.08] dark:text-gray-400">
            {tag.count}
          </span>
        ) : null}
      </button>

      <div className="flex w-0 items-center gap-0.5 overflow-hidden opacity-0 transition-all duration-150 group-hover:w-auto group-hover:pl-0.5 group-hover:opacity-100">
        <button
          type="button"
          onClick={() => onAddChild(tag)}
          className="inline-flex size-5 items-center justify-center rounded text-gray-400 transition-colors hover:bg-black/[0.08] hover:text-gray-700 dark:hover:bg-white/[0.12] dark:hover:text-gray-100"
          title="添加子标签"
          aria-label={`为 ${tag.name} 添加子标签`}
        >
          <FolderPlus className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => onEdit(tag)}
          className="inline-flex size-5 items-center justify-center rounded text-gray-400 transition-colors hover:bg-black/[0.08] hover:text-gray-700 dark:hover:bg-white/[0.12] dark:hover:text-gray-100"
          title="编辑标签"
          aria-label={`编辑 ${tag.name}`}
        >
          <Pencil className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(tag)}
          className="inline-flex size-5 items-center justify-center rounded text-gray-400 transition-colors hover:bg-red-500/15 hover:text-red-500 dark:hover:text-red-400"
          title="删除标签"
          aria-label={`删除 ${tag.name}`}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {TAG_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          onClick={() => onChange(color)}
          aria-label={`选择颜色 ${color}`}
          className={cn(
            "size-6 rounded-full transition-[box-shadow]",
            value === color && "ring-2 ring-gray-400 ring-offset-2 dark:ring-offset-[#1a1a1a]",
          )}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}

export default function TagPanel() {
  const tags = useTagStore((state) => state.tags);
  const addTag = useTagStore((state) => state.addTag);
  const deleteTag = useTagStore((state) => state.deleteTag);
  const updateTag = useTagStore((state) => state.updateTag);
  const openLibrary = useNavigationStore((state) => state.openLibrary);
  const setTagIds = useFilterStore((state) => state.setTagIds);
  const setFolderId = useFilterStore((state) => state.setFolderId);
  const selectFolder = useFolderStore((state) => state.selectFolder);
  const runCurrentQuery = useLibraryQueryStore((state) => state.runCurrentQuery);

  const [searchQuery, setSearchQuery] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [addingParent, setAddingParent] = useState<Tag | null>(null);
  const [newTagName, setNewTagName] = useState("");
  const [selectedColor, setSelectedColor] = useState(TAG_COLORS[0]);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [deletingTag, setDeletingTag] = useState<Tag | null>(null);

  const totalCount = useMemo(() => flattenTagTree(tags).length, [tags]);
  const filteredTags = useMemo(() => filterTagTree(tags, searchQuery), [tags, searchQuery]);

  const groupTags = useMemo(
    () => filteredTags.filter((tag) => (tag.children?.length ?? 0) > 0),
    [filteredTags],
  );
  const standaloneTags = useMemo(
    () => filteredTags.filter((tag) => (tag.children?.length ?? 0) === 0),
    [filteredTags],
  );

  const openAddDialog = (parent: Tag | null = null) => {
    setAddingParent(parent);
    setNewTagName("");
    setSelectedColor(parent?.color ?? TAG_COLORS[0]);
    setIsAdding(true);
  };

  const handleAddTag = async () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    await addTag(trimmed, selectedColor, addingParent?.id ?? null);
    setIsAdding(false);
    setAddingParent(null);
    setNewTagName("");
  };

  const openEditDialog = (tag: Tag) => {
    setEditingTag(tag);
    setEditName(tag.name);
    setEditColor(tag.color);
  };

  const handleSaveTag = async () => {
    if (!editingTag) return;
    const trimmed = editName.trim();
    if (!trimmed) return;
    await updateTag(editingTag.id, trimmed, editColor);
    setEditingTag(null);
  };

  const confirmDeleteTag = async () => {
    if (!deletingTag) return;
    await deleteTag(deletingTag.id);
    setDeletingTag(null);
  };

  const openFilesForTag = async (tag: Tag) => {
    setTagIds(collectTagIds(tag));
    setFolderId(null);
    selectFolder(null);
    openLibrary("all");
    await runCurrentQuery(null);
  };

  return (
    <div className={appPanelClass}>
      <div className={cn(appPanelHeaderClass, "gap-3 px-5 py-3")}>
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="text-[15px] font-semibold text-gray-900 dark:text-gray-100">标签管理</h2>
          <span className={cn(appPanelMetaClass, "tabular-nums")}>{totalCount}</span>
        </div>

        <div className="app-no-drag flex items-center gap-2">
          <div className="relative w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="搜索标签"
              className="h-8 rounded-lg border-transparent bg-black/[0.04] pl-8 pr-7 text-[13px] dark:bg-white/[0.06]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                aria-label="清空搜索"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          <Button variant="outline" size="sm" onClick={() => openAddDialog()}>
            <Plus className="h-3.5 w-3.5" />
            新建标签
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-2">
        {filteredTags.length === 0 ? (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center">
            <TagIcon className="h-10 w-10 text-gray-300 dark:text-gray-700" />
            <p className="mt-3 text-[13px] text-gray-400 dark:text-gray-500">
              {searchQuery ? "没有匹配的标签" : "还没有标签"}
            </p>
            {!searchQuery ? (
              <Button variant="outline" size="sm" className="mt-4" onClick={() => openAddDialog()}>
                <Plus className="h-3.5 w-3.5" />
                新建标签
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {standaloneTags.length > 0 ? (
              <section className="rounded-xl bg-black/[0.025] p-4 dark:bg-white/[0.028]">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-[12px] font-medium text-gray-500 dark:text-gray-400">
                    {groupTags.length > 0 ? "未分组" : "全部标签"}
                    <span className="ml-1.5 tabular-nums opacity-70">{standaloneTags.length}</span>
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {standaloneTags.map((tag) => (
                    <TagChip
                      key={tag.id}
                      tag={tag}
                      onOpenFiles={(item) => void openFilesForTag(item)}
                      onEdit={openEditDialog}
                      onAddChild={openAddDialog}
                      onDelete={setDeletingTag}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {groupTags.map((group) => {
              const children = flattenTagTree(group.children ?? []);
              return (
                <section
                  key={group.id}
                  className="group/block rounded-xl bg-black/[0.025] p-4 dark:bg-white/[0.028]"
                >
                  <div className="mb-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openFilesForTag(group)}
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      <span
                        className="size-2.5 flex-shrink-0 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                      <span className="truncate text-[13px] font-semibold text-gray-800 dark:text-gray-100">
                        {group.name}
                      </span>
                      <span className={cn(appPanelMetaClass, "tabular-nums")}>
                        {children.length}
                      </span>
                    </button>
                    <div className="ml-auto flex items-center gap-1 opacity-0 transition-opacity group-hover/block:opacity-100">
                      <button
                        type="button"
                        onClick={() => openAddDialog(group)}
                        className="inline-flex size-6 items-center justify-center rounded-md text-gray-400 hover:bg-black/[0.06] hover:text-gray-700 dark:hover:bg-white/[0.1] dark:hover:text-gray-100"
                        title="添加子标签"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDialog(group)}
                        className="inline-flex size-6 items-center justify-center rounded-md text-gray-400 hover:bg-black/[0.06] hover:text-gray-700 dark:hover:bg-white/[0.1] dark:hover:text-gray-100"
                        title="编辑分组"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTag(group)}
                        className="inline-flex size-6 items-center justify-center rounded-md text-gray-400 hover:bg-red-500/15 hover:text-red-500 dark:hover:text-red-400"
                        title="删除分组"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {children.map((child) => (
                      <TagChip
                        key={child.id}
                        tag={child}
                        onOpenFiles={(item) => void openFilesForTag(item)}
                        onEdit={openEditDialog}
                        onAddChild={openAddDialog}
                        onDelete={setDeletingTag}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      <Dialog
        open={isAdding}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setIsAdding(false);
            setAddingParent(null);
            setNewTagName("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{addingParent ? "创建子标签" : "创建标签"}</DialogTitle>
            <DialogDescription className="sr-only">
              {addingParent
                ? `在 “${addingParent.name}” 下创建子标签。`
                : "输入标签名称并选择颜色。"}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <Input
              value={newTagName}
              onChange={(event) => setNewTagName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && void handleAddTag()}
              placeholder="标签名称"
              autoFocus
            />
            <ColorPicker value={selectedColor} onChange={setSelectedColor} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsAdding(false)}>
              取消
            </Button>
            <Button onClick={() => void handleAddTag()}>添加</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editingTag}
        onOpenChange={(isOpen) => {
          if (!isOpen) setEditingTag(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>编辑标签</DialogTitle>
            <DialogDescription className="sr-only">修改标签名称或颜色。</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <Input
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && void handleSaveTag()}
              placeholder="新名称"
              autoFocus
            />
            <ColorPicker value={editColor} onChange={setEditColor} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditingTag(null)}>
              取消
            </Button>
            <Button onClick={() => void handleSaveTag()}>保存</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deletingTag}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeletingTag(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除标签</DialogTitle>
            <DialogDescription>
              确认删除「{deletingTag?.name}」及其子标签？关联素材不会被删除。
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeletingTag(null)}>
              取消
            </Button>
            <Button variant="destructive" onClick={() => void confirmDeleteTag()}>
              删除
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
