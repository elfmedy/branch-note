## 中文

打开已有笔记，在命令面板选择 **移到笔记下…**，再选父笔记。例如，把已经写好的「行李清单」移到「旅行计划」下。移动父笔记时，子笔记和附件会一起移动。选择 **撤销上次页面操作** 可以一次还原。

- 右键 Markdown 笔记或目录，选择 **新建笔记** 即可在当前条目下创建笔记。尚无首页的目录打开后只显示标题和 **开始书写**。
- 打开目录首页后，可在命令面板选择 **仅删除本篇笔记文件，保留子项…**。确认框会显示具体路径。文件列表里的原生删除仍可删除整个目录。
- 删除或撤销期间遇到同路径替换文件会停止操作。撤销首页删除后可以继续撤销之前的移动。修复了回收站拒绝操作时的成功提示，并保留第三方目录菜单的原有命令。

最低要求为 Obsidian **1.13.7**。38 项单元测试和 37 项 Windows 桌面 Sandbox 检查通过。桌面验证环境为 Obsidian 1.15.1 和 Quiet Tree 0.4.3。[中文使用指南](https://github.com/elfmedy/branch-note/blob/0.2.0/docs/guide.zh-CN.md)

## English

Open an existing note, run **Move under another note…** in the command palette, and choose its parent. Moving a parent carries its child notes and attachments. **Undo last page action** restores the previous layout in one step.

- Choose **New note** on a Markdown note or folder to create a child. A folder without a home opens to its title and **Start writing**.
- With a folder’s home note open, use **Delete this note file, keep children…** in the command palette. The confirmation shows the file path. The native explorer delete action can still remove the entire folder.
- Deletion and move undo stop if another file replaces the expected note. Undoing home deletion preserves earlier move history. Failed trash operations are reported, and third-party folder menu callbacks are preserved.

Requires Obsidian **1.13.7+**. All 38 unit tests and 37 Windows desktop Sandbox checks passed. Desktop testing used Obsidian 1.15.1 and Quiet Tree 0.4.3. [Usage guide](https://github.com/elfmedy/branch-note/blob/0.2.0/docs/guide.md) · [Validation](https://github.com/elfmedy/branch-note/blob/0.2.0/VALIDATION.md)

For manual installation, download all three release assets into `.obsidian/plugins/branch-note/`.
