import { TFile, TFolder, type App, type Menu, type MenuItem, type TAbstractFile } from "obsidian";
import {
  BranchError,
  homeOf,
  parentPath,
  type FilePort,
  type Node,
} from "./core";

export class ObsidianFiles implements FilePort {
  constructor(
    private app: App,
    private move: (file: TAbstractFile, to: string) => Promise<void>,
  ) {}
  identity(path: string): TAbstractFile | undefined {
    return this.app.vault.getAbstractFileByPath(path || "/") ?? undefined;
  }
  get(path: string): Node | undefined {
    const file = this.app.vault.getAbstractFileByPath(path || "/");
    return file
      ? {
          path: file.path,
          name: file.name,
          kind: file instanceof TFolder ? "folder" : "file",
        }
      : undefined;
  }
  children(path: string): Node[] {
    const folder = this.app.vault.getAbstractFileByPath(path || "/");
    return folder instanceof TFolder
      ? folder.children.map((file) => ({
          path: file.path,
          name: file.name,
          kind: file instanceof TFolder ? "folder" : "file",
        }))
      : [];
  }
  private file(path: string): TFile {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) throw new BranchError("missing", path);
    return file;
  }
  read(path: string): Promise<string> {
    return this.app.vault.read(this.file(path));
  }
  create(path: string, content: string): Promise<TFile> {
    return this.app.vault.create(path, content);
  }
  async mkdir(path: string): Promise<void> {
    await this.app.vault.createFolder(path);
  }
  async rename(from: string, to: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(from);
    if (!file) throw new BranchError("missing", from);
    await this.move(file, to);
  }
  async trash(path: string): Promise<void> {
    await this.moveToTrash(this.file(path));
  }
  private async moveToTrash(file: TAbstractFile): Promise<void> {
    // Older hosts resolve with void. Since 1.15.1 an explicit false means failure.
    const result: unknown = await this.app.fileManager.trashFile(file);
    if (result === false) throw new BranchError("trashFailed", file.path);
  }
  async removeEmpty(path: string): Promise<void> {
    const folder = this.app.vault.getAbstractFileByPath(path);
    if (!(folder instanceof TFolder) || folder.children.length)
      throw new BranchError("changed", path);
    // Hidden files may exist on disk without appearing in TFolder.children.
    const entries = await this.app.vault.adapter.list(path);
    if (entries.files.length || entries.folders.length || this.identity(path) !== folder)
      throw new BranchError("changed", path);
    await this.moveToTrash(folder);
  }
}

/** The native explorer builds its folder creation group before firing file-menu. */
export function folderNewNoteItem(menu: Menu): MenuItem | undefined {
  type NativeItem = MenuItem & { section?: string; iconEl?: HTMLElement; titleEl?: HTMLElement };
  const host = window as Window & { i18next?: { t?(key: string): string } };
  const key = "plugins.file-explorer.menu-opt-new-note";
  const title = host.i18next?.t?.(key);
  if (!title || title === key) return;
  const items = (menu as Menu & { items?: NativeItem[] }).items;
  if (!Array.isArray(items)) return;
  const matches = items.filter((item) =>
    item.section === "action-primary" && item.titleEl?.textContent === title &&
    item.iconEl?.querySelector(".lucide-edit"),
  );
  return matches.length === 1 ? matches[0] : undefined;
}
export interface ExplorerItem {
  file: TAbstractFile;
  selfEl: HTMLElement;
  collapsed?: boolean;
  setCollapsed?(value: boolean): Promise<void>;
  onSelfClick?(event: MouseEvent): void;
}
export interface Explorer {
  containerEl: HTMLElement;
  fileItems: Record<string, ExplorerItem>;
  getSortedFolderItems(folder: TFolder): ExplorerItem[];
  requestSort(): void;
  fileBeingRenamed?: TAbstractFile | null;
  activeDom?: ExplorerItem | null;
  revealActiveFile?(): void;
  revealInFolder?(file: TAbstractFile): void;
}

/** Keep native home rows accessible if an internal explorer hook is unavailable. */
export function canRepresentFolder(view: Explorer, path: string): boolean {
  return (
    typeof view.fileItems[path]?.onSelfClick === "function" &&
    typeof view.revealActiveFile === "function" &&
    typeof view.revealInFolder === "function"
  );
}

/** Hidden homes are represented by their folder when native navigation reveals them. */
export function routeHomeReveals(view: Explorer, fs: FilePort): () => void {
  let active = true;
  const cleanups: (() => void)[] = [];
  const folderItem = (file: TAbstractFile): ExplorerItem | undefined => {
    const parent = parentPath(file.path);
    return canRepresentFolder(view, parent) && homeOf(fs, parent)?.path === file.path
      ? view.fileItems[parent]
      : undefined;
  };
  if (typeof view.revealActiveFile === "function") {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- Retain identity and delegate with the original receiver.
    const previous = view.revealActiveFile;
    const own = Object.hasOwn(view, "revealActiveFile");
    const reveal = (): void => {
      const original = view.activeDom;
      const folder = active && original ? folderItem(original.file) : undefined;
      if (!folder) return previous.call(view);
      // Native reveal is synchronous (including scheduling a later reveal when hidden).
      // Its saved parent pointer can still refer to a home removed by the sort filter.
      view.activeDom = folder;
      try {
        previous.call(view);
      } finally {
        if (view.activeDom === folder) view.activeDom = original;
      }
    };
    view.revealActiveFile = reveal;
    cleanups.push(() => {
      if (view.revealActiveFile === reveal) {
        if (own) view.revealActiveFile = previous;
        else delete view.revealActiveFile;
      }
    });
  }
  if (typeof view.revealInFolder === "function") {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- Retain identity and delegate with the original receiver.
    const previous = view.revealInFolder;
    const own = Object.hasOwn(view, "revealInFolder");
    const reveal = (file: TAbstractFile): void => {
      previous.call(view, (active && folderItem(file)?.file) || file);
    };
    view.revealInFolder = reveal;
    cleanups.push(() => {
      if (view.revealInFolder === reveal) {
        if (own) view.revealInFolder = previous;
        else delete view.revealInFolder;
      }
    });
  }
  return () => {
    active = false;
    for (const cleanup of cleanups) cleanup();
  };
}
export function isExplorer(value: unknown): value is Explorer {
  const view = value as Partial<Explorer> | null;
  return (
    !!view?.containerEl &&
    !!view.fileItems &&
    typeof view.getSortedFolderItems === "function" &&
    typeof view.requestSort === "function"
  );
}
export function filterHomes(view: Explorer, fs: FilePort): () => void {
  // Keep the exact wrapper identity for cleanup; delegate with the original receiver.
  // eslint-disable-next-line @typescript-eslint/unbound-method -- Call with the original receiver and retain method identity for cleanup.
  const previous = view.getSortedFolderItems,
    own = Object.hasOwn(view, "getSortedFolderItems");
  let active = true;
  function filtered(this: Explorer, folder: TFolder): ExplorerItem[] {
    const items = previous.call(this, folder);
    if (!active || !canRepresentFolder(this, folder.path)) return items;
    const home = homeOf(fs, folder.path);
    return home ? items.filter((item) => item.file.path !== home.path) : items;
  }
  view.getSortedFolderItems = filtered;
  view.requestSort();
  return () => {
    active = false;
    if (view.getSortedFolderItems === filtered) {
      if (own) view.getSortedFolderItems = previous;
      else delete (view as Partial<Explorer>).getSortedFolderItems;
    }
    view.requestSort();
  };
}
