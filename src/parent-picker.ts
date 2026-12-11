import { App, FuzzySuggestModal, TFile, TFolder, type TAbstractFile } from "obsidian";
import { canNestUnder, equalName } from "./core";

export class ParentPicker extends FuzzySuggestModal<TAbstractFile> {
  private candidates: TAbstractFile[];

  constructor(app: App, source: TAbstractFile, placeholder: string, private choose: (target: TAbstractFile) => void) {
    super(app);
    this.setPlaceholder(placeholder);
    this.candidates = app.vault.getAllLoadedFiles().filter(item => {
      if (!canNestUnder(source.path, item.path)) return false;
      if (item instanceof TFolder) return !item.isRoot();
      if (!(item instanceof TFile) || item.extension.toLowerCase() !== "md") return false;
      // A home is already represented by its folder in the picker.
      return !item.parent || item.parent.isRoot() || !equalName(item.name, item.parent.name + ".md");
    });
  }

  getItems(): TAbstractFile[] { return this.candidates; }

  getItemText(item: TAbstractFile): string { return item.path; }

  onChooseItem(item: TAbstractFile): void { this.choose(item); }
}
