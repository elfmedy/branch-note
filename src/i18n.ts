export type Language = "auto" | "zh" | "en";
const en = {
  language: "Language",
  auto: "Follow Obsidian",
  languageDescription: "Choose the language used by Branch Note.",
  newNote: "New note",
  newChild: "Create a note under the current note",
  moveUnder: "Move under another note…",
  chooseParent: "Choose a parent note",
  moved: "Moved to",
  invalidParent: "Choose a different parent outside the note being moved.",
  untitled: "Untitled",
  start: "Start writing",
  folderTitle: "Folder name",
  empty: "There’s no page here yet.",
  homeReady: "The page is ready.",
  openHome: "Open page",
  placeholder: "Write your first thought…",
  done: "Done",
  saved: "Saved",
  saving: "Saving…",
  retry: "Retry save",
  deleteHome: "Delete this note file, keep children…",
  removeFile: "Delete note file",
  keepChildren: "The folder and everything else in it will be kept.",
  trashFailed: "Could not move the item to trash.",
  undo: "Undo last page action",
  undone: "Last page action undone.",
  created: "Child note created.",
  deleted: "Note file deleted. Folder and children kept.",
  recover: "Recover unsaved page",
  recovered: "Your unsaved draft is available in the page editor.",
  conflict:
    "A file or folder already occupies this path. Nothing will be overwritten.",
  missing: "The page or file no longer exists.",
  unsupported: "Only Markdown notes can have child notes.",
  invalidName: "Folder names cannot start with a dot, contain reserved characters, or use a reserved system name.",
  changed:
    "The file changed elsewhere. Your action was stopped to preserve those changes.",
  partial:
    "The operation could not be fully restored. Review the affected paths before continuing.",
  failure:
    "The operation failed. Your files have not been intentionally overwritten.",
  unsaved:
    "Could not save this page. The draft is retained; use Recover unsaved page to reopen it.",
  chooseRecovery: "No unsaved page drafts to recover.",
  recoveryHelp:
    "Copy the text below into a note. Drafts remain available even if their original folder was moved or deleted.",
  selectText: "Select text",
};
export type TextKey = keyof typeof en;
const zh: Record<TextKey, string> = {
  language: "语言",
  auto: "跟随 Obsidian",
  languageDescription: "选择 Branch Note 使用的界面语言。",
  newNote: "新建笔记",
  newChild: "在当前笔记下新建笔记",
  moveUnder: "移到笔记下…",
  chooseParent: "选择要移入的父笔记",
  moved: "已移至",
  invalidParent: "请选择其他父笔记，目标须在当前笔记及其子项之外。",
  untitled: "未命名",
  start: "开始书写",
  folderTitle: "目录名称",
  empty: "这里还没有正文页。",
  homeReady: "正文页已创建。",
  openHome: "打开正文",
  placeholder: "写下第一句话……",
  done: "完成书写",
  saved: "已保存",
  saving: "正在保存……",
  retry: "重试保存",
  deleteHome: "仅删除本篇笔记文件，保留子项…",
  removeFile: "删除笔记文件",
  keepChildren: "所在目录和其中其余内容都会保留。",
  trashFailed: "无法将该项目移至回收站。",
  undo: "撤销上次页面操作",
  undone: "已撤销上次页面操作。",
  created: "已新建子笔记。",
  deleted: "笔记文件已删除，目录和子项已保留。",
  recover: "恢复未保存的页面",
  recovered: "已在页面编辑器中恢复未保存的草稿。",
  conflict: "目标路径已有文件或目录，操作已停止，不会覆盖。",
  missing: "页面或文件已不存在。",
  unsupported: "只有 Markdown 笔记可以创建子笔记。",
  invalidName: "目录名不能以英文句点（.）开头，也不能使用路径符号或系统保留名称。",
  changed: "文件已被其他操作修改，本次操作已停止，以保留这些更改。",
  partial: "操作未能完整恢复，请检查相关路径后再继续。",
  failure: "操作失败，未主动覆盖任何已有文件。",
  unsaved: "页面保存失败，草稿已保留，可通过“恢复未保存的页面”重新打开。",
  chooseRecovery: "没有需要恢复的草稿。",
  recoveryHelp:
    "可复制下方文本并粘贴到笔记中。即使原目录已移动或删除，草稿仍会保留。",
  selectText: "选择全文",
};
export const text = (
  language: Exclude<Language, "auto">,
  key: TextKey,
): string => (language === "zh" ? zh : en)[key];
export function languageFrom(value: unknown): Language {
  return value === "zh" || value === "en" ? value : "auto";
}
export function resolveLanguage(
  language: Language,
  obsidianLanguage: string,
): Exclude<Language, "auto"> {
  return language === "auto"
    ? obsidianLanguage.toLowerCase().startsWith("zh")
      ? "zh"
      : "en"
    : language;
}
