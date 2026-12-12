import {
  ItemView,
  TFile,
  TFolder,
  type Events,
  type TAbstractFile,
  type Vault,
  type WorkspaceLeaf,
  type ViewStateResult,
} from "obsidian";
import type BranchNotePlugin from "./main";
import { basename, BranchError, equalName, homeOf, join, parentPath, validName } from "./core";
export const HOME_VIEW = "branch-note-home";

// Keep 0.1.0 recovery data readable; writing now happens entirely in the native editor.
export interface Draft {
  folder: string;
  content: string;
  before: { path?: string; content: string };
}

export class HomeView extends ItemView {
  navigation = true;
  folder?: TFolder;
  constructor(
    leaf: WorkspaceLeaf,
    private plugin: BranchNotePlugin,
  ) {
    super(leaf);
    const vault = this.app.vault;
    this.registerEvent((vault as Events).on("config-changed", (key) => {
      if (key === "readableLineLength") this.updateWidth();
    }));
    const updateHomeFile = (file: TAbstractFile, oldPath?: string) => {
      if (!(file instanceof TFile) || !this.folder) return;
      const path = join(this.folder.path, this.folder.name + ".md");
      if (equalName(file.path, path) || (oldPath && equalName(oldPath, path)))
        this.updatePrompt();
    };
    this.registerEvent(vault.on("create", updateHomeFile));
    this.registerEvent(vault.on("delete", updateHomeFile));
    this.registerEvent(vault.on("rename", (file, oldPath) => {
      updateHomeFile(file, oldPath);
      const folder = this.folder;
      if (!folder || !(file instanceof TFolder)) return;
      if (file === folder && basename(oldPath) !== folder.name) {
        this.contentEl.querySelector(".inline-title")?.setText(folder.name);
        (this.leaf as WorkspaceLeaf & { updateHeader?(): void }).updateHeader?.();
        this.updatePrompt();
      }
      if (file === folder || folder.path.startsWith(file.path + "/"))
        this.app.workspace.requestSaveLayout();
    }));
  }
  getViewType(): string {
    return HOME_VIEW;
  }
  getDisplayText(): string {
    return this.folder?.name ?? "Branch Note";
  }
  getIcon(): string {
    return "file-text";
  }
  getState(): Record<string, unknown> {
    return { folder: this.folder?.path };
  }
  async setState(state: unknown, result: ViewStateResult): Promise<void> {
    const path = (state as { folder?: unknown })?.folder;
    const folder =
      typeof path === "string"
        ? this.app.vault.getAbstractFileByPath(path)
        : null;
    this.folder = folder instanceof TFolder ? folder : undefined;
    this.render();
    await super.setState(state, result);
  }
  render(): void {
    this.contentEl.empty();
    this.contentEl.addClass("bn-home");
    const folder = this.folder;
    if (!folder) return;
    const page = this.contentEl.createDiv({ cls: "markdown-preview-view" });
    this.updateWidth();
    const body = page.createDiv({ cls: "markdown-preview-sizer bn-home-body" });
    const title = body.createDiv({
      cls: "inline-title",
      text: folder.name,
      attr: {
        contenteditable: "plaintext-only",
        role: "textbox",
        "aria-label": this.plugin.t("folderTitle"),
        tabindex: "0",
        enterkeyhint: "done",
      },
    });
    const prompt = body.createDiv({ cls: "bn-writing-prompt" });
    prompt.createEl("p", { cls: "bn-writing-hint" });
    const start = prompt.createEl("button", {
      cls: "mod-cta bn-start",
    });
    this.updatePrompt();
    const saveTitle = async (): Promise<boolean> => {
      const name = title.innerText;
      if (name === folder.name) return true;
      title.contentEditable = "false";
      try {
        if (!validName(name)) throw new BranchError("invalidName");
        if (this.app.vault.getFolderByPath(folder.path) !== folder)
          throw new BranchError("changed");
        await this.app.fileManager.renameFile(folder, join(parentPath(folder.path), name));
        return true;
      } catch (error) {
        title.setText(folder.name);
        this.plugin.report(error);
        return false;
      } finally {
        title.contentEditable = "plaintext-only";
      }
    };
    let rename: Promise<boolean> | undefined;
    title.addEventListener("blur", () => {
      const saving = saveTitle();
      rename = saving;
      void saving.then(() => { if (rename === saving) rename = undefined; });
    });
    title.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") title.setText(folder.name);
      title.blur();
    });
    // Commit an edited title on the button's click, so that click sees its own save result.
    start.addEventListener("mousedown", (event) => {
      if (event.button === 0 && title.ownerDocument.activeElement === title)
        event.preventDefault();
    });
    const startWriting = async () => {
      if (start.disabled || this.folder !== folder) return;
      start.disabled = true;
      try {
        const openingExisting = !!homeOf(this.plugin.files, folder.path);
        title.blur();
        if (rename && !(await rename)) return;
        if (this.app.vault.getFolderByPath(folder.path) !== folder)
          throw new BranchError("changed");
        const path = openingExisting
          ? homeOf(this.plugin.files, folder.path)?.path
          : await this.plugin.service.createHome(folder.path, folder);
        if (!path) return;
        this.plugin.refresh();
        if (this.leaf.view === this && this.folder === folder)
          await this.plugin.openMarkdown(path, this.leaf);
      } catch (error) {
        this.plugin.report(error);
      } finally {
        rename = undefined;
        start.disabled = false;
      }
    };
    start.addEventListener("click", () => { void startWriting(); });
  }
  private updatePrompt(): void {
    const hasHome = this.folder && homeOf(this.plugin.files, this.folder.path);
    this.contentEl.querySelector(".bn-writing-hint")?.setText(this.plugin.t(hasHome ? "homeReady" : "empty"));
    this.contentEl.querySelector(".bn-start")?.setText(this.plugin.t(hasHome ? "openHome" : "start"));
  }
  private updateWidth(): void {
    const vault = this.app.vault as Vault & { getConfig?(key: string): unknown };
    this.contentEl.querySelector(".markdown-preview-view")
      ?.toggleClass("is-readable-line-width", vault.getConfig?.("readableLineLength") !== false);
  }
  updateLanguage(): void {
    this.updatePrompt();
    this.contentEl.querySelector(".inline-title")?.setAttribute("aria-label", this.plugin.t("folderTitle"));
  }
}
