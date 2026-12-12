/* Run only in the explicitly authorized Obsidian Sandbox via Obsidian's developer CLI.
 * This script creates and permanently removes only its own uniquely named fixture.
 * Test results are returned to the caller; no existing notes or settings are changed. */
(async () => {
  if (app.vault.getName() !== "Obsidian Sandbox")
    throw new Error("Sandbox only");
  const plugin = app.plugins.plugins["branch-note"];
  if (!plugin) throw new Error("Enable Branch Note first");
  const root = `__branch_note_qa_${Date.now()}`;
  const results = [];
  const originalLeaf = app.workspace.activeLeaf;
  const originalLeaves = new Set();
  app.workspace.iterateAllLeaves((l) => originalLeaves.add(l));
  const originalLanguage = plugin.language;
  let leaf = app.workspace.getLeaf("tab");
  app.workspace.setActiveLeaf(leaf, { focus: true });
  const wait = () => new Promise((r) => setTimeout(r, 160));
  const ok = (value, message) => {
    if (!value) throw new Error(message);
  };
  const test = async (name, fn) => {
    await fn();
    results.push({ name, pass: true });
  };
  const file = (path) => app.vault.getAbstractFileByPath(`${root}/${path}`);
  const mkdir = (path) => app.vault.createFolder(`${root}/${path}`);
  const create = (path, text = "") => app.vault.create(`${root}/${path}`, text);
  const read = (path) => app.vault.read(file(path));
  const explorer = app.workspace.getLeavesOfType("file-explorer")[0].view;
  let capturedMenu;
  let nativeItems;
  const capture = (folder) => {
    const trigger = app.workspace.trigger;
    app.workspace.trigger = function (...args) {
      if (args[0] === "file-menu")
        nativeItems = args[1].items
          .filter((i) => i.titleEl)
          .map((i) => ({
            item: i,
            title: i.titleEl.textContent,
            callback: i.callback,
          }));
      const r = trigger.apply(this, args);
      if (args[0] === "file-menu") capturedMenu = args[1];
      return r;
    };
    try {
      explorer.onFileContextMenu(
        new MouseEvent("contextmenu", { clientX: 150, clientY: 200 }),
        folder,
      );
    } finally {
      app.workspace.trigger = trigger;
    }
    const menu = capturedMenu;
    menu?.hide();
    return menu;
  };
  await app.vault.createFolder(root);
  try {
    await test("Empty folder: no home on open; no visible expand arrow", async () => {
      await mkdir("Empty");
      await plugin.openFolder(`${root}/Empty`);
      await wait();
      ok(
        leaf.view.getViewType() === "branch-note-home",
        "Missing placeholder view",
      );
      const body = leaf.view.contentEl.querySelector(".bn-home-body");
      const title = body?.querySelector(":scope > .inline-title");
      const prompt = title?.nextElementSibling;
      ok(title?.textContent === "Empty" && prompt?.matches(".bn-writing-prompt"), "Expected a separate prompt below the title");
      const hint = prompt.querySelector(".bn-writing-hint");
      const start = prompt.querySelector("button");
      ok(prompt.children.length === 2 && hint?.textContent === plugin.t("empty") &&
        start?.textContent === plugin.t("start"), "Missing the status or its single action");
      const titleBox = title.getBoundingClientRect(), promptBox = prompt.getBoundingClientRect();
      ok(Math.abs(titleBox.left - promptBox.left) < 1 && promptBox.top >= titleBox.bottom &&
        promptBox.width <= titleBox.width && hint.getBoundingClientRect().height > 0, "Prompt layout is misaligned or hidden");
      for (const language of ["en", "zh"]) {
        await plugin.setLanguage(language);
        ok(hint.textContent === plugin.t("empty") && start.textContent === plugin.t("start"),
          "Open prompt did not follow the language change");
      }
      await plugin.setLanguage(originalLanguage);
      ok(!file("Empty/Empty.md"), "Opening created a file");
      explorer.revealInFolder(file("Empty"));
      await wait();
      const row = explorer.fileItems[`${root}/Empty`].selfEl;
      ok(row.classList.contains("bn-leaf"), "Leaf class missing");
      const arrow = row.querySelector(".collapse-icon");
      ok(
        !arrow || getComputedStyle(arrow).visibility === "hidden",
        "Arrow visible",
      );
      const quietTree = app.plugins.plugins["quiet-tree"];
      if (quietTree.settings?.trigger === "row")
        ok(row.classList.contains("qt-sortable"), "Quiet Tree row drag unavailable");
      else
        ok(row.querySelector(".qt-handle"), "Quiet Tree handle missing");
      ok(!row.querySelector(".bn-menu,.bn-icon"), "Unexpected decoration");
    });
    await test("Folder title matches the native title with readable line length on and off", async () => {
      const previous = app.vault.config.readableLineLength;
      await create("Layout.md");
      const metrics = (selector) => {
        const title = leaf.view.contentEl.querySelector(selector);
        const box = title.getBoundingClientRect(), style = getComputedStyle(title);
        return [box.left, box.top, box.width, box.height, parseFloat(style.fontSize)];
      };
      try {
        for (const readable of [false, true]) {
          await plugin.openFolder(root + "/Empty");
          app.vault.setConfig("readableLineLength", readable);
          await wait();
          const folder = metrics(".bn-home .inline-title");
          await plugin.openMarkdown(root + "/Layout.md", leaf, { state: { mode: "source" } });
          await wait();
          const note = metrics(".markdown-source-view .inline-title");
          ok(note[2] > 0 && folder.every((n, i) => Math.abs(n - note[i]) < 1),
            `Title geometry differs (readable=${readable}): ${folder} vs ${note}`);
        }
      } finally {
        app.vault.setConfig("readableLineLength", previous);
      }
    });
    await test("Folder title edits rename the folder and children without creating a home", async () => {
      const folder = await mkdir("Title");
      await create("Title/Child.md", "child");
      await plugin.openFolder(folder.path);
      const title = leaf.view.contentEl.querySelector(".inline-title");
      const edit = (name, key, composing = false) => {
        title.focus();
        title.textContent = name;
        title.dispatchEvent(new KeyboardEvent("keydown", { key, isComposing: composing, bubbles: true, cancelable: true }));
      };
      edit("尚在输入", "Enter", true);
      ok(document.activeElement === title && file("Title") === folder, "IME confirmation submitted the title");
      edit("Cancelled", "Escape");
      ok(title.textContent === "Title", "Escape did not restore the folder name");
      edit("改名", "Enter");
      await plugin.service.drain();
      ok(file("改名") === folder && await read("改名/Child.md") === "child" && !file("改名/改名.md"), "Rename changed folder contents");
      ok(leaf.tabHeaderInnerTitleEl.textContent === "改名", "Tab label is stale");
      await plugin.service.undo();
      ok(title.textContent === "Title" && leaf.view.getState().folder === root + "/Title", "Undo did not update the open title");
      for (const invalid of ["", "A/B", "Empty"]) {
        edit(invalid, "Enter");
        await plugin.service.drain();
        await wait();
        ok(title.textContent === "Title" && file("Title") === folder, "Invalid or conflicting name was kept");
      }
      title.focus();
      title.textContent = "Written";
      const start = leaf.view.contentEl.querySelector(".bn-start");
      start.focus();
      start.click();
      await wait();
      ok(leaf.view.file === file("Written/Written.md") && leaf.view.getViewType() === "markdown" &&
        await read("Written/Child.md") === "child", "Start did not use the committed folder title");
    });
    await test("A hidden title leaves both the folder and its child visible", async () => {
      const folder = await mkdir("Visible");
      const child = await create("Visible/Child.md", "keep");
      await plugin.openFolder(folder.path);
      const title = leaf.view.contentEl.querySelector(".inline-title");
      title.focus();
      title.textContent = ".hidden";
      title.blur();
      await plugin.service.drain();
      await wait();
      ok(title.textContent === "Visible" && file("Visible") === folder &&
        file("Visible/Child.md") === child && !await app.vault.adapter.exists(root + "/.hidden"),
        "Hidden rename moved or unindexed the folder");
    });
    await test("Undo never targets a replacement created before the title rename finishes", async () => {
      const original = await mkdir("OriginalTitle");
      await plugin.openFolder(original.path);
      const title = leaf.view.contentEl.querySelector(".inline-title");
      const files = plugin.files, rename = files.rename, owned = Object.hasOwn(files, "rename");
      let replacement;
      files.rename = async function (from, to) {
        await rename.call(this, from, to);
        if (from === root + "/OriginalTitle" && to === root + "/NewTitle") {
          await app.vault.rename(original, root + "/MovedTitle");
          replacement = await mkdir("NewTitle");
          await create("NewTitle/Unrelated.md", "keep");
        }
      };
      try {
        title.focus();
        title.textContent = "NewTitle";
        title.blur();
        await plugin.service.drain();
      } finally {
        if (owned) files.rename = rename;
        else delete files.rename;
      }
      let error;
      try { await plugin.service.undo(); } catch (e) { error = e; }
      ok(error?.code === "changed" && replacement && file("NewTitle") === replacement &&
        file("MovedTitle") === original && !file("OriginalTitle") && await read("NewTitle/Unrelated.md") === "keep",
        "Undo moved a replacement or its contents");
    });
    await test("Moving an ancestor preserves the focused title draft and commits at the new path", async () => {
      const parent = await mkdir("Ancestor");
      const child = await mkdir("Ancestor/Child");
      await plugin.openFolder(child.path);
      const title = leaf.view.contentEl.querySelector(".inline-title");
      title.focus();
      title.textContent = "编辑中";
      await app.vault.rename(parent, root + "/MovedAncestor");
      await wait();
      ok(document.activeElement === title && title.textContent === "编辑中", "Ancestor rename replaced the draft");
      title.blur();
      await plugin.service.drain();
      ok(file("MovedAncestor/编辑中") === child && !file("MovedAncestor/编辑中/编辑中.md"),
        "Draft committed at the wrong path or created a home");
    });
    await test("A failed title blocks its own Start click and a later activation succeeds on the first try", async () => {
      const folder = await mkdir("RetryTitle");
      await plugin.openFolder(folder.path);
      const title = leaf.view.contentEl.querySelector(".inline-title");
      const start = leaf.view.contentEl.querySelector(".bn-start");
      title.focus();
      title.textContent = "A/B";
      if (start.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })))
        start.focus();
      await wait();
      start.click();
      await wait();
      ok(title.textContent === folder.name && !file("RetryTitle/RetryTitle.md"), "Failed rename created a home");
      title.focus();
      title.textContent = ".hidden";
      start.focus(); // Tab away from an invalid title without activating Start.
      await wait();
      start.blur();
      start.focus();
      start.click();
      await wait();
      ok(leaf.view.getViewType() === "markdown" && leaf.view.file === file("RetryTitle/RetryTitle.md"),
        "A previous failure swallowed the next click");
    });
    await test("Folder click opens page without toggling expansion", async () => {
      await create("Empty/Child.md");
      await wait();
      const item = explorer.fileItems[`${root}/Empty`];
      await item.setCollapsed(true);
      await plugin.openMarkdown(`${root}/Empty/Child.md`, leaf);
      item.selfEl.querySelector(".nav-folder-title-content").dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          button: 0,
        }),
      );
      await wait();
      ok(
        leaf.view.getViewType() === "branch-note-home",
        "Actual folder click did not open page",
      );
      ok(item.collapsed, "Name click toggled folder");
    });
    await test("Arrow still expands children", async () => {
      const item = explorer.fileItems[`${root}/Empty`];
      item.selfEl.querySelector(".collapse-icon").dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          button: 0,
        }),
      );
      await wait();
      ok(!item.collapsed, "Arrow failed to expand");
    });
    await test("Start writing creates an empty file and immediately opens the native editor", async () => {
      await plugin.openFolder(root + "/Empty");
      const view = leaf.view;
      ok(
        !view.contentEl.querySelector("textarea"),
        "Custom editor still exists",
      );
      view.contentEl.querySelector(".bn-start").click();
      await plugin.service.drain();
      await wait();
      ok(
        leaf.view.getViewType() === "markdown" &&
          leaf.view.file?.path === root + "/Empty/Empty.md",
        "Start did not open native Markdown",
      );
      ok(
        (await read("Empty/Empty.md")) === "",
        "Start did not create an empty file",
      );
      await plugin.openFolder(root + "/Empty");
      ok(
        leaf.view.getViewType() === "markdown",
        "Empty home showed prompt again",
      );
    });
    await test("Same-name home is hidden; siblings and Quiet Tree order remain", async () => {
      const sorted = explorer.getSortedFolderItems(file("Empty"));
      ok(!sorted.some((x) => x.file.name === "Empty.md"), "Home not hidden");
      ok(
        sorted.some((x) => x.file.name === "Child.md"),
        "Child hidden",
      );
      ok(app.plugins.plugins["quiet-tree"], "Quiet Tree disabled");
    });
    const newNoteItem = (target) => {
      const items = capture(target).items;
      const matches = items.filter(i => i.titleEl?.textContent === plugin.t("newNote"));
      ok(matches.length === 1 && matches[0].section === "action-primary", "Expected one primary New note");
      ok(!items.some(i => i.titleEl?.textContent === plugin.t("deleteHome")), "Palette deletion in context menu");
      return matches[0];
    };
    await test("Folder reuses the native New note item and preserves other native actions", async () => {
      const item = newNoteItem(file("Empty"));
      ok(nativeItems.some(n => n.item === item), "New note was appended instead of reused");
      for (const original of nativeItems.filter(n => n.item !== item))
        ok(original.item.callback === original.callback && original.item.titleEl.textContent === original.title, "Other native action changed");
      item.callback(new MouseEvent("click"));
      await plugin.service.drain();
      await wait();
      ok(file(`Empty/${plugin.t("untitled")}.md`), "Folder menu created child in wrong place");
    });
    await test("A third-party folder menu and lookalike explorer pencil actions keep their callbacks", async () => {
      const folder = file("Empty");
      const Menu = capture(folder).constructor;
      const nativeTitle = window.i18next.t("plugins.file-explorer.menu-opt-new-note");
      for (const [source, title] of [
        ["review-custom-folder-menu", nativeTitle],
        ["review-custom-folder-menu", "Rename"],
        ["file-explorer-context-menu", "Rename"],
      ]) {
        const menu = new Menu();
        let called = 0;
        menu.addItem(item => item.setSection("action-primary").setTitle(title)
          .setIcon("lucide-edit").onClick(() => { called++; }));
        const item = menu.items[0], callback = item.callback;
        plugin.menu(menu, folder, source);
        ok(item.callback === callback && item.titleEl.textContent === title, "Borrowed a different action");
        item.callback(new MouseEvent("click"));
        ok(called === 1, "Original callback did not run");
      }
    });
    await test("Nonempty ordinary note promotes with content and one-step undo", async () => {
      const text = "---\ntag: 测试\n---\n# Original\n[[Elsewhere]]";
      await create("Original.md", text);
      newNoteItem(file("Original.md")).callback(new MouseEvent("click"));
      await plugin.service.drain();
      await wait();
      ok(
        (await read("Original/Original.md")) === text,
        "Original content changed",
      );
      ok(file(`Original/${plugin.t("untitled")}.md`), "Missing child");
      await plugin.service.undo();
      ok((await read("Original.md")) === text, "Undo failed");
      ok(!file("Original"), "Promotion folder left over");
    });
    await test("Empty source promotes into empty home opened directly in native editor", async () => {
      await create("Blank.md");
      await plugin.create(`${root}/Blank.md`);
      await plugin.openFolder(`${root}/Blank`);
      ok(
        leaf.view.getViewType() === "markdown",
        "Empty promoted page incorrectly showed prompt",
      );
      ok((await read("Blank/Blank.md")) === "", "Empty original changed");
    });
    await test("Pre-existing matching file automatically opens in native editor", async () => {
      await mkdir("External");
      await create("External/External.md", "Made outside Branch Note");
      await plugin.openFolder(`${root}/External`);
      ok(
        leaf.view.file?.path === `${root}/External/External.md`,
        "External matching note not recognized",
      );
    });
    await test("Native FileManager rename synchronizes home and preserves child", async () => {
      await create("External/Keep.md", "keep");
      await app.fileManager.renameFile(file("External"), `${root}/Renamed`);
      ok(
        (await read("Renamed/Renamed.md")) === "Made outside Branch Note",
        "Home not renamed",
      );
      ok((await read("Renamed/Keep.md")) === "keep", "Child changed");
    });
    await test("Rename collision is rejected before changing paths", async () => {
      await create("Renamed/Conflict.md", "do not overwrite");
      let rejected = false;
      try {
        await app.fileManager.renameFile(file("Renamed"), `${root}/Conflict`);
      } catch (e) {
        rejected = e.code === "conflict";
      }
      ok(rejected, "Conflict not rejected");
      ok(
        file("Renamed/Renamed.md") && !file("Conflict"),
        "Partial rename on conflict",
      );
      ok(
        (await read("Renamed/Conflict.md")) === "do not overwrite",
        "Conflict file changed",
      );
    });
    await test("Raw vault rename is followed for external changes", async () => {
      await app.vault.rename(file("Renamed"), `${root}/Moved`);
      await plugin.service.drain();
      ok(file("Moved/Moved.md"), "External rename not followed");
    });
    await test("Palette deletion confirms the file, retains descendants and is undoable", async () => {
      await plugin.openFolder(root + "/Moved");
      const command = app.commands.commands["branch-note:delete-home"];
      ok(command.checkCallback(true), "Palette command unavailable on a home");
      command.checkCallback(false);
      await wait();
      const dialog = () => [...document.querySelectorAll(".modal")].find(
        el => el.querySelector(".modal-title")?.textContent === plugin.t("removeFile"),
      );
      ok(dialog()?.textContent.includes(root + "/Moved/Moved.md"), "Confirmation missing file path");
      dialog().querySelector("button.mod-cancel").click();
      ok(file("Moved/Moved.md"), "Cancel deleted file");
      app.commands.executeCommandById("branch-note:delete-home");
      await wait();
      [...dialog().querySelectorAll("button")].find(b => b.textContent === plugin.t("removeFile")).click();
      await wait();
      await plugin.service.drain();
      await wait();
      ok(file("Moved") && !file("Moved/Moved.md"), "Home deletion failed");
      ok(file("Moved/Keep.md"), "Child deleted");
      leaf = app.workspace.activeLeaf;
      ok(
        leaf.view.getViewType() === "branch-note-home",
        "Delete did not open placeholder",
      );
      await plugin.service.undo();
      ok(
        (await read("Moved/Moved.md")) === "Made outside Branch Note",
        "Deleted content not recovered",
      );
    });
    await test("Child creation on folder without home leaves home absent", async () => {
      await mkdir("NoHome");
      await plugin.create(`${root}/NoHome`);
      ok(!file("NoHome/NoHome.md"), "Child creation also created homepage");
    });
    await test("A rejected system trash operation keeps the note open and preserves undo history", async () => {
      const target = file("Moved/Moved.md");
      await plugin.openFolder(root + "/Moved");
      const originalTrash = app.fileManager.trashFile;
      app.fileManager.trashFile = async (item) => {
        if (item === target) return false;
        return originalTrash.call(app.fileManager, item);
      };
      try {
        let failure;
        try { await plugin.deleteHome(target.path, target); }
        catch (error) { failure = error.code; }
        ok(failure === "trashFailed" && leaf.view.file === target, "Deletion failure was not restored");
      } finally {
        app.fileManager.trashFile = originalTrash;
      }
      // The preceding operation created the child in NoHome.
      await plugin.service.undo();
      ok(file("NoHome").children.length === 0 && file("Moved/Moved.md") === target, "Unexpected undo entry");
    });
    await test("Native Delete menu and keyboard still request deletion of the whole folder", async () => {
      explorer.revealInFolder(file("Moved"));
      await wait();
      const tree = explorer.tree;
      const selection = [...tree.selectedDoms],
        originalPrompt = app.fileManager.promptForDeletion;
      const requested = [];
      app.fileManager.promptForDeletion = async (f) => {
        ok(f.path === root + "/Moved", "Unexpected deletion target");
        requested.push(f.path);
        return false;
      };
      try {
        const menu = capture(file("Moved"));
        const native = menu.items.find(
          (i) =>
            i.section === "danger" &&
            i.iconEl?.querySelector(".lucide-trash-2"),
        );
        await native.callback();
        await wait();
        tree.selectedDoms.clear();
        tree.selectedDoms.add(explorer.fileItems[root + "/Moved"]);
        const event = new KeyboardEvent("keydown", {
          key: "Delete",
          cancelable: true,
        });
        Object.defineProperty(event, "targetNode", {
          value: explorer.containerEl,
        });
        tree.scope.keys
          .find((k) => k.key === "Delete" && k.modifiers === "")
          .func(event);
        await wait();
        ok(requested.length === 2, "Native deletion prompt was bypassed");
        ok(
          file("Moved/Moved.md") && file("Moved/Keep.md"),
          "Cancel deleted content",
        );
      } finally {
        app.fileManager.promptForDeletion = originalPrompt;
        tree.selectedDoms.clear();
        for (const item of selection)
          if (!item.file.path.startsWith(root)) tree.selectedDoms.add(item);
      }
    });
    await test("Folder without a home reserves the home name and plain notes cannot delete a home", async () => {
      const name = plugin.t("untitled");
      const folder = await mkdir(name);
      newNoteItem(folder).callback(new MouseEvent("click"));
      await plugin.service.drain();
      await wait();
      ok(file(`${name}/${name} 1.md`) && !file(`${name}/${name}.md`), "Child consumed home name");
      await plugin.openMarkdown(root + "/Original.md", leaf);
      ok(!app.commands.commands["branch-note:delete-home"].checkCallback(true), "Deletion offered on a plain note");
    });
    await test("Settings contain exactly one bilingual language selector", async () => {
      const tab = app.setting.pluginTabs.find((t) => t.id === "branch-note");
      ok(tab.getSettingDefinitions().length === 1, "Extra settings");
      await plugin.setLanguage("en");
      ok(tab.getSettingDefinitions()[0].name === "Language", "English missing");
      ok(
        capture(file("Empty")).items.some(
          (i) => i.titleEl?.textContent === "New note",
        ),
        "English menu missing",
      );
      await plugin.setLanguage("zh");
      ok(tab.getSettingDefinitions()[0].name === "语言", "Chinese missing");
      ok(
        capture(file("Empty")).items.some(
          (i) => i.titleEl?.textContent === "新建笔记",
        ),
        "Chinese menu missing",
      );
    });
    await test("Link targets continue to resolve after promotion and folder rename", async () => {
      ok(
        app.vault.getConfig("alwaysUpdateLinks") === true,
        "Requires automatic link updates in Sandbox",
      );
      await create("LinkTarget.md", "target");
      await create("Ref.md", `[[${root}/LinkTarget]]`);
      await wait();
      await plugin.create(`${root}/LinkTarget.md`);
      await wait();
      const promoted = await read("Ref.md");
      const target = promoted.match(/\[\[([^\]|]+)/)?.[1];
      ok(
        app.metadataCache.getFirstLinkpathDest(target, `${root}/Ref.md`)
          ?.path === `${root}/LinkTarget/LinkTarget.md`,
        "Promotion broke incoming link",
      );
      await app.fileManager.renameFile(
        file("LinkTarget"),
        `${root}/LinkRenamed`,
      );
      await wait();
      const renamed = (await read("Ref.md")).match(/\[\[([^\]|]+)/)?.[1];
      ok(
        app.metadataCache.getFirstLinkpathDest(renamed, `${root}/Ref.md`)
          ?.path === `${root}/LinkRenamed/LinkRenamed.md`,
        "Rename broke incoming link",
      );
    });
    await test("Native home-file rename also renames its containing folder", async () => {
      await app.fileManager.renameFile(
        file("LinkRenamed/LinkRenamed.md"),
        `${root}/LinkRenamed/TitleRenamed.md`,
      );
      await wait();
      ok(
        file("TitleRenamed/TitleRenamed.md") && !file("LinkRenamed"),
        "Editor rename did not synchronize folder",
      );
      ok(
        (await read("TitleRenamed/TitleRenamed.md")) === "target",
        "Editor rename changed content",
      );
      const target = (await read("Ref.md")).match(/\[\[([^\]|]+)/)?.[1];
      ok(
        app.metadataCache.getFirstLinkpathDest(target, `${root}/Ref.md`)
          ?.path === `${root}/TitleRenamed/TitleRenamed.md`,
        "Editor rename broke incoming link",
      );
    });
    await test("An open prompt tracks external home creation, moves and deletion without disturbing title edits", async () => {
      await mkdir("Draft");
      await plugin.openFolder(root + "/Draft");
      const body = leaf.view.contentEl;
      const start = body.querySelector(".bn-start"), hint = body.querySelector(".bn-writing-hint");
      const title = body.querySelector(".inline-title");
      title.focus();
      title.textContent = "Draft renamed";
      const status = async (present) => {
        await wait();
        ok(start.textContent === plugin.t(present ? "openHome" : "start") &&
          hint.textContent === plugin.t(present ? "homeReady" : "empty"), "Stale home status");
        ok(title.textContent === "Draft renamed" && document.activeElement === title, "Prompt update interrupted editing");
      };
      const first = await create("Draft/Draft.md", "external");
      await status(true);
      await app.vault.rename(first, root + "/Elsewhere.md");
      await status(false);
      await app.vault.rename(first, root + "/Draft/DRAFT.md");
      await status(true);
      await app.vault.delete(first, true);
      await status(false);
      const existing = await create("Draft/Draft.md", "external wins");
      await status(true);
      start.click();
      await plugin.service.drain();
      await wait();
      ok(
        leaf.view.getViewType() === "markdown" &&
          leaf.view.file === existing && file("Draft renamed/Draft renamed.md") === existing &&
          await app.vault.read(existing) === "external wins",
        "Open page lost the title edit or replaced existing content",
      );
      await mkdir("ExternalEmpty");
      await create("ExternalEmpty/ExternalEmpty.md", "");
      await plugin.openFolder(root + "/ExternalEmpty");
      ok(
        leaf.view.getViewType() === "markdown",
        "External empty home showed prompt",
      );
    });
    const chooseMoveParent = async (path) => {
      ok(app.commands.executeCommandById("branch-note:move-under"), "Move command unavailable");
      const input = [...document.querySelectorAll("input")].find(el => el.placeholder === plugin.t("chooseParent"));
      ok(input, "Parent picker did not open");
      input.value = path;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await wait();
      const choice = [...input.closest(".prompt").querySelectorAll(".suggestion-item")]
        .find(el => el.textContent === path);
      ok(choice, "Target not found in picker: " + path);
      choice.click();
      await plugin.service.drain();
      await wait();
    };
    await test("Palette moves a note under an existing note and one undo restores both paths", async () => {
      const packing = await create("Packing.md", "passport");
      const trip = await create("Trip.md", "itinerary");
      await plugin.openMarkdown(packing.path, leaf);
      await chooseMoveParent(trip.path);
      ok(file("Trip/Packing.md") === packing && leaf.view.file === packing, "Open note did not follow move");
      ok(file("Trip/Trip.md") === trip, "Target note lost");
      const hidden = root + "/Trip/.later";
      await app.vault.adapter.write(hidden, "keep");
      try {
        let failure;
        try { await plugin.service.undo(); } catch (error) { failure = error.code; }
        ok(failure === "changed" && await app.vault.adapter.read(hidden) === "keep", "Hidden file lost");
        ok(file("Trip/Packing.md") === packing && file("Trip/Trip.md") === trip, "Failed undo split the branch");
      } finally {
        if (await app.vault.adapter.exists(hidden)) await app.vault.adapter.remove(hidden);
      }
      await plugin.service.undo();
      ok(file("Packing.md") === packing && file("Trip.md") === trip && !file("Trip"), "Move undo incomplete");
    });
    await test("Choosing a parent from an open home carries the branch and attachments", async () => {
      await mkdir("Group");
      const home = await create("Group/Group.md", "parent");
      const attachment = await create("Group/list.txt", "keep");
      await plugin.openMarkdown(home.path, leaf);
      await chooseMoveParent(root + "/NoHome");
      ok(file("NoHome/Group/Group.md") === home && file("NoHome/Group/list.txt") === attachment, "Branch split");
      ok(!file("NoHome/NoHome.md"), "Created an unwanted target home");
      await plugin.service.undo();
      ok(file("Group/Group.md") === home && file("Group/list.txt") === attachment, "Branch undo failed");
    });
    await test("Palette confirmation protects a home replaced while switching away from the editor", async () => {
      await mkdir("Confirmed");
      const original = await create("Confirmed/Confirmed.md", "original");
      const path = original.path;
      await plugin.openMarkdown(path, leaf);
      app.commands.executeCommandById("branch-note:delete-home");
      await wait();
      const dialog = [...document.querySelectorAll(".modal")].find(el => el.textContent.includes(path));
      ok(dialog, "Missing confirmation for original path");
      const previous = leaf.setViewState;
      const owned = Object.hasOwn(leaf, "setViewState");
      let replacement;
      leaf.setViewState = async function (state, ...args) {
        if (!replacement && state.type === "branch-note-home") {
          await app.vault.rename(original, root + "/PreservedOriginal.md");
          replacement = await app.vault.create(path, "replacement");
        }
        return previous.call(this, state, ...args);
      };
      try {
        dialog.querySelector("button.mod-destructive").click();
        for (let i = 0; i < 20 && dialog.isConnected; i++) await wait();
        ok(!dialog.isConnected, "Deletion did not finish");
        ok(replacement && file("Confirmed/Confirmed.md") === replacement, "Replacement was deleted");
        ok(file("PreservedOriginal.md") === original && await app.vault.read(original) === "original", "Original lost");
        ok(leaf.view.file === replacement && await app.vault.read(replacement) === "replacement", "Wrong editor after refusal");
      } finally {
        if (owned) leaf.setViewState = previous;
        else delete leaf.setViewState;
        if (dialog.isConnected) dialog.querySelector("button.mod-cancel")?.click();
      }
    });
    await test("Undo deletion then undo move restores both original notes", async () => {
      const child = await create("TwiceChild.md", "child");
      const parent = await create("TwiceParent.md", "parent");
      await plugin.service.moveUnder(child.path, parent.path);
      const home = parent.path;
      await plugin.service.deleteHome(home, parent);
      await plugin.service.undo();
      ok(app.vault.getAbstractFileByPath(home) !== parent, "Expected a newly restored Obsidian file");
      await plugin.service.undo();
      ok(file("TwiceChild.md") === child && !file("TwiceParent"), "Move history was blocked");
      ok(await read("TwiceParent.md") === "parent", "Restored parent content changed");
    });
    await test("A home replaced between undo steps is preserved and the move can be retried", async () => {
      const child = await create("RaceChild.md", "child");
      const parent = await create("RaceParent.md", "parent");
      await plugin.service.moveUnder(child.path, parent.path);
      const home = parent.path, nestedChild = child.path;
      const files = plugin.files;
      const rename = files.rename;
      const owned = Object.hasOwn(files, "rename");
      let replacement, error;
      files.rename = async function (from, to) {
        await rename.call(this, from, to);
        if (from === nestedChild && to === root + "/RaceChild.md") {
          await app.vault.rename(parent, root + "/OriginalParent.md");
          replacement = await app.vault.create(home, "replacement");
        }
      };
      try { await plugin.service.undo(); }
      catch (e) { error = e; }
      finally {
        if (owned) files.rename = rename;
        else delete files.rename;
      }
      ok(error?.code === "changed", "Undo accepted a different home");
      ok(app.vault.getAbstractFileByPath(nestedChild) === child && !file("RaceChild.md"), "Child rollback failed");
      ok(replacement && app.vault.getAbstractFileByPath(home) === replacement, "Replacement was moved");
      await app.vault.rename(replacement, root + "/Replacement.md");
      await app.vault.rename(parent, home);
      await plugin.service.undo();
      ok(file("RaceChild.md") === child && file("RaceParent.md") === parent, "Retry failed");
      ok(await read("Replacement.md") === "replacement", "Replacement content changed");
    });
    await test("Recovery command exposes drafts even when the original folder is gone", async () => {
      const path = `${root}/Removed`;
      await plugin.retainDraft({
        folder: path,
        content: "orphaned thought",
        before: { content: "" },
      });
      app.commands.executeCommandById("branch-note:recover-page");
      await wait();
      const content = document.querySelector(".bn-recovery");
      try {
        ok(
          content?.querySelector("textarea")?.value === "orphaned thought",
          "Orphan draft inaccessible",
        );
        content.querySelector("button").click();
        const field = content.querySelector("textarea");
        ok(
          field.selectionEnd - field.selectionStart === field.value.length,
          "Cannot select draft for copying",
        );
      } finally {
        content
          ?.closest(".modal")
          ?.querySelector(".modal-close-button, .modal-header-button")
          ?.click();
        await plugin.clearDraft(path);
      }
    });
  } catch (error) {
    results.push({ pass: false, error: String(error), stack: error.stack });
  } finally {
    await plugin.service.drain();
    await plugin.setLanguage(originalLanguage);
    const extra = [];
    app.workspace.iterateAllLeaves((l) => {
      if (!originalLeaves.has(l)) extra.push(l);
    });
    for (const added of extra) added.detach();
    if (originalLeaf)
      app.workspace.setActiveLeaf(originalLeaf, { focus: false });
    const fixture = app.vault.getAbstractFileByPath(root);
    if (
      fixture &&
      fixture.path === root &&
      root.startsWith("__branch_note_qa_")
    )
      await app.vault.delete(fixture, true);
    plugin.refresh();
  }
  return {
    appVersion: app.getVersion?.(),
    enabled: [...app.plugins.enabledPlugins],
    results,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
  };
})();
