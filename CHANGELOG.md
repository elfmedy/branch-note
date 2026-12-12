# Changelog

## 0.2.1

- Rename a folder without a home by editing its inline title. The title follows Obsidian’s page margins and readable line length.
- The **Start writing** prompt explains when there is no page yet. If a home appears elsewhere, the open tab offers **Open page** and preserves your title edit.
- Reject hidden folder names, preserve title edits when an ancestor moves, and protect replacement folders during rename undo. After an invalid title, the next independent **Start writing** click works immediately.

## 0.2.0

- Move an existing note under another note from the command palette. Moving a parent carries its children and attachments. One undo restores the previous layout.
- Use **New note** on a Markdown note or folder to create a child. A folder without a home opens to its title and **Start writing**.
- Delete just the current home file from the command palette. The confirmation shows the file path.
- Protect replaced files during deletion and move undo, preserve move history after undoing a deletion, and report failed trash operations.
- Preserve third-party folder menu actions when identifying the native **New note** item.

## 0.1.4

- Select the new child note's title using Obsidian's native new-note behavior, so it can be named immediately.
- Keep home notes and native folder arrows accessible when internal folder-click or reveal hooks are unavailable.
- Add issue-derived Sandbox regressions for same-name Base/Canvas isolation, special-character paths, external renames, reveal behavior and missing-hook fallback. No new features or settings.

## 0.1.3

- Present the core workflow with a concise overview and a real Obsidian screenshot.
- Provide separate English and Simplified Chinese pages, with detailed behavior and development instructions in linked guides.
- Put community-plugin installation first and include the new documentation in source archives.
- Keep plugin behavior and settings unchanged.

## 0.1.2

- Add Follow Obsidian alongside Chinese and English in the single language setting. Preserve existing explicit language choices.
- Reveal a hidden home as its folder, preventing native auto-reveal from expanding that folder after opening its home. Cover previously rendered homes and deferred reveal when reopening the mobile sidebar.
- Keep native reveal of ordinary child files and explicit arrow expansion intact.

## 0.1.1

- Group plugin commands in a dedicated, separated context-menu section on files and folders.
- Start writing creates an empty home immediately and opens the native Markdown editor.
- Existing homes open directly even when empty; remove the custom writing area.
- Preserve native folder deletion and the Delete key. Offer Delete home note separately only when a home exists.
- Retain recovery access to legacy 0.1.0 drafts.

## 0.1.0

- Direct **New child note / 新建子笔记** action on Markdown notes and folders.
- Promote ordinary notes into same-name directory homes while preserving content.
- Open homes in the native editor; create absent homes on first substantive input.
- Hide homes in the explorer; show arrows only for visible children.
- Synchronize folder/home renames; retain children when deleting a home.
- Guarded file-operation undo and local draft recovery.
- One English/Chinese language setting.
- MIT license, automated release checks and an attested release workflow.
