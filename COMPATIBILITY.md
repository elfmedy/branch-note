# Compatibility

## Verified

The **0.2.1** folder title and writing prompt passed 43 desktop Sandbox checks on Windows with Obsidian **1.15.1** and Quiet Tree **0.4.3**. [Validation record](VALIDATION.md)

**0.2.0** was exercised on Windows with Obsidian **1.15.1** and Quiet Tree **0.4.3**. The 37 desktop Sandbox checks covered creating and moving notes, carrying descendants and attachments, undo, preserving files replaced during an operation, native menu callbacks and title focus. See [validation](VALIDATION.md) for the release test record.

### Earlier release baseline

Obsidian desktop **1.13.7** (installer 1.12.7), Windows; Quiet Tree **0.2.2** in the authorized Sandbox. Both load orders, individual unload/reload, hidden home visibility, saved sibling order, drag handle retention and suppression of canceled clicks were tested. Native Markdown editing and incoming wiki-link resolution were checked with automatic link updates enabled. All writing uses the native Markdown editor; no custom input area is installed.

## API boundary

The production bundle imports only `obsidian`. No Node.js, Electron, network requests, `innerHTML` or remote assets. `Vault` and `FileManager` manage files and honor the user's trash preference, including temporary empty directories during rollback. Explicit home creation reuses an existing same-name file without overwriting it.

There is no public file-explorer API for this interaction. Guarded adapters use internal `getSortedFolderItems` and item `onSelfClick` to filter homes and handle folder clicks. Since 0.1.2, `revealActiveFile` and `revealInFolder` map hidden homes to their folder item: a previously rendered home retains its native parent pointer after hiding, which otherwise makes auto-reveal expand the folder. Native auto-reveal is synchronous; the adapter temporarily substitutes its target and restores it in `finally`. Deferred reveal uses the same guarded route when the sidebar reappears. Ordinary children keep native reveal behavior. The explorer uses its primary creation section for New note. On a folder, Branch Note binds the existing New note item to the same child-creation operation as on a Markdown note. If the native item cannot be identified, the explorer keeps its own creation action. Native deletion commands retain their original callbacks. Wrappers retain receivers, delegate to existing providers and restore only methods they still own. Disabled wrappers safely delegate when another plugin wraps later. Owned classes, observers and frame callbacks are removed on unload.

Folder renaming and same-directory home-file title renaming wrap `FileManager.renameFile`, tracking their own operations to avoid recursion. Renaming a home through the native editor synchronizes the parent directory; moving the home out to another directory retains native move behavior. Raw folder rename events follow external changes while the plugin is active. The minimum version is deliberately the tested 1.13.7; future versions still need verification.

## Limits

- Since 0.1.4, hiding a home requires the folder click hook and both native reveal hooks. If one is unavailable, the home stays visible and folder arrows/clicks retain native access. This is a guarded fallback for missing hooks, not a guarantee against every future change to internal API behavior.

- No physical Android/iOS or macOS tests. Obsidian 1.13.7 mobile emulation covers synthetic touch-origin clicks and sidebar/reveal behavior; it does not emulate iOS WebKit or certify a physical device. `isDesktopOnly: false` means no desktop-only runtime imports. The reported iPhone issue was on Obsidian 1.13.7 (365); confirmation on that device is still needed.
- No broad guarantee for icon, replacement tree, sync or other folder-home plugins. No row icons or trailing buttons are added. Do not enable another same-name folder-home plugin simultaneously.
- Native deletion (including single folders, keyboard Delete and bulk deletion), root-vault operations and attachments remain native. Only the explicit Branch Note command-palette action for deleting just the current note file deletes the matching Markdown while retaining children.
- External rename conflicts preserve existing files and report the conflict. Renames made while disabled cannot be reconstructed because no association metadata is stored.
- Link rewriting follows Obsidian's preference and resolution rules. Branch Note does not rewrite arbitrary text itself.
- Legacy 0.1.0 recovery drafts may contain note text and are retained only in plugin `data.json`. They remain copyable even if the original folder is gone. Archives exclude all saved data.
- File-operation undo covers the current session's last 20 actions, refusing to discard new edits or overwrite occupied paths. Native editor undo is separate.
