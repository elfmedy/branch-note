export type Node = { path: string; name: string; kind: "file" | "folder" };
export interface FilePort {
  get(path: string): Node | undefined;
  identity(path: string): object | undefined;
  children(path: string): Node[];
  read(path: string): Promise<string>;
  create(path: string, content: string): Promise<object>;
  mkdir(path: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  trash(path: string): Promise<void>;
  removeEmpty(path: string): Promise<void>;
}
export type Failure =
  | "invalidParent"
  | "trashFailed"
  | "conflict"
  | "missing"
  | "unsupported"
  | "invalidName"
  | "changed"
  | "partial";
export class BranchError extends Error {
  constructor(
    public code: Failure,
    public detail = "",
  ) {
    super(`${code}: ${detail}`);
  }
}
export const join = (parent: string, name: string): string =>
  parent && parent !== "/" ? `${parent}/${name}` : name;
export const basename = (path: string): string => path.split("/").at(-1) ?? "";
export const parentPath = (path: string): string =>
  path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
export const stem = (name: string): string => name.replace(/\.md$/i, "");
export const equalName = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();
export function validName(name: string): boolean {
  return (
    !!name.trim() &&
    name === name.trim() &&
    !/[\\/:*?"<>|]/.test(name) &&
    !name.split("").some((c) => c.charCodeAt(0) < 32) &&
    !/[. ]$/.test(name) &&
    !name.startsWith(".") &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
  );
}
export function homeOf(fs: FilePort, folder: string): Node | undefined {
  if (!folder || folder === "/" || fs.get(folder)?.kind !== "folder") return;
  return fs
    .children(folder)
    .find(
      (n) => n.kind === "file" && equalName(n.name, `${basename(folder)}.md`),
    );
}
export function pageFolder(fs: FilePort, path: string): string | undefined {
  if (fs.get(path)?.kind === "folder") return path;
  const parent = parentPath(path);
  return homeOf(fs, parent)?.path === path ? parent : undefined;
}
export function visibleChildren(fs: FilePort, folder: string): Node[] {
  const home = homeOf(fs, folder);
  return fs.children(folder).filter((n) => n.path !== home?.path);
}
export function canNestUnder(source: string, target: string): boolean {
  return !!target && target !== "/" && !equalName(source, target) &&
    !target.toLowerCase().startsWith(source.toLowerCase() + "/") &&
    !equalName(parentPath(source), target);
}
function available(fs: FilePort, path: string, except?: string): void {
  if (
    fs
      .children(parentPath(path))
      .some((n) => n.path !== except && equalName(n.name, basename(path)))
  )
    throw new BranchError("conflict", path);
}
export class BranchService {
  private tail: Promise<unknown> = Promise.resolve();
  private history: (() => Promise<void>)[] = [];
  // Only files recreated by our own undo inherit the previous file's history.
  private restoredFrom = new WeakMap<object, object>();
  constructor(public fs: FilePort) {}
  get canUndo(): boolean {
    return this.history.length > 0;
  }
  drain(): Promise<unknown> {
    return this.tail;
  }
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const work = this.tail.then(fn);
    this.tail = work.catch(() => undefined);
    return work;
  }
  private remember(undo: () => Promise<void>): void {
    this.history = [...this.history.slice(-19), undo];
  }
  private async rollback(
    actions: (() => Promise<void>)[],
    error: unknown,
  ): Promise<never> {
    const failures: string[] = [];
    for (const action of actions.reverse()) {
      try {
        await action();
      } catch (e) {
        failures.push(String(e));
      }
    }
    if (failures.length)
      throw new BranchError(
        "partial",
        `${String(error)}; ${failures.join("; ")}`,
      );
    throw error;
  }
  private assertIdentity(path: string, expected: object | undefined): void {
    if (!expected || this.fs.identity(path) !== expected)
      throw new BranchError("changed", path);
  }
  private assertHistoryIdentity(path: string, expected: object | undefined): void {
    const current = this.fs.identity(path);
    if (!current || !expected ||
      (this.restoredFrom.get(current) ?? current) !== (this.restoredFrom.get(expected) ?? expected))
      throw new BranchError("changed", path);
  }
  private async moveAndTrack(
    from: string, to: string, expected: object | undefined, revert: (() => Promise<void>)[],
  ): Promise<void> {
    this.assertHistoryIdentity(from, expected);
    const originalParent = this.fs.identity(parentPath(from));
    available(this.fs, to);
    await this.fs.rename(from, to);
    revert.push(async () => {
      this.assertHistoryIdentity(to, expected);
      this.assertIdentity(parentPath(from), originalParent);
      available(this.fs, from);
      await this.fs.rename(to, from);
    });
  }
  private async promote(path: string, folder: string, revert: (() => Promise<void>)[]): Promise<void> {
    const original = this.fs.identity(path);
    await this.fs.mkdir(folder);
    const identity = this.fs.identity(folder);
    revert.push(async () => {
      this.assertIdentity(folder, identity);
      await this.fs.removeEmpty(folder);
    });
    await this.moveAndTrack(path, join(folder, basename(path)), original, revert);
  }
  createChild(
    path: string,
    untitled: string,
  ): Promise<{ child: string; folder: string }> {
    return this.serial(async () => {
      const node = this.fs.get(path);
      if (!node) throw new BranchError("missing", path);
      const owner = pageFolder(this.fs, path);
      const promote = node.kind === "file" && !owner;
      if (promote && !/\.md$/i.test(node.name))
        throw new BranchError("unsupported", path);
      const folder = owner ?? join(parentPath(path), stem(node.name));
      if (promote) {
        if (!validName(stem(node.name)))
          throw new BranchError("invalidName", node.name);
        available(this.fs, folder);
      }
      let child = join(folder, `${untitled}.md`),
        index = 1;
      while (
        equalName(basename(child), `${basename(folder)}.md`) ||
        this.fs.children(folder).some((n) => equalName(n.name, basename(child)))
      )
        child = join(folder, `${untitled} ${index++}.md`);
      const original = promote ? await this.fs.read(path) : "";
      const home = join(folder, node.name);
      const undo: (() => Promise<void>)[] = [];
      try {
        if (promote) {
          await this.promote(path, folder, undo);
        }
        await this.fs.create(child, "");
      } catch (e) {
        return this.rollback(undo, e);
      }
      this.remember(async () => {
        if (
          this.fs.get(child)?.kind !== "file" ||
          (await this.fs.read(child)) !== ""
        )
          throw new BranchError("changed", child);
        if (promote) {
          if (
            this.fs
              .children(folder)
              .some((n) => n.path !== child && n.path !== home) ||
            this.fs.get(home)?.kind !== "file" ||
            (await this.fs.read(home)) !== original
          )
            throw new BranchError("changed", folder);
          available(this.fs, path);
        }
        await this.fs.trash(child);
        if (promote) {
          try {
            await this.fs.rename(home, path);
            await this.fs.removeEmpty(folder);
          } catch (e) {
            // Recover only into empty paths; never replace external changes.
            const restore: (() => Promise<void>)[] = [];
            if (this.fs.get(path) && !this.fs.get(home))
              restore.push(() => this.fs.rename(path, home));
            restore.unshift(async () => { await this.fs.create(child, ""); });
            return this.rollback(restore, e);
          }
        }
      });
      return { child, folder };
    });
  }
  moveUnder(sourcePath: string, targetPath: string): Promise<void> {
    const selectedSource = this.fs.identity(sourcePath);
    const selectedTarget = this.fs.identity(targetPath);
    return this.serial(async () => {
      this.assertIdentity(sourcePath, selectedSource);
      this.assertIdentity(targetPath, selectedTarget);
      const source = pageFolder(this.fs, sourcePath) ?? sourcePath;
      const target = pageFolder(this.fs, targetPath) ?? targetPath;
      const moved = this.fs.get(source);
      const parent = this.fs.get(target);
      if (!moved || !parent) throw new BranchError("missing");
      if (!source || source === "/" || !canNestUnder(source, target))
        throw new BranchError("invalidParent", target);
      if ([moved, parent].some(n => n.kind === "file" && !/\.md$/i.test(n.name)))
        throw new BranchError("unsupported");
      const promote = parent.kind === "file";
      const folder = promote ? join(parentPath(target), stem(parent.name)) : target;
      const destination = join(folder, moved.name);
      if (promote) {
        if (!validName(stem(parent.name))) throw new BranchError("invalidName", parent.name);
        available(this.fs, folder);
      }
      if (equalName(moved.name, basename(folder) + ".md"))
        throw new BranchError("conflict", destination);
      available(this.fs, destination);
      const sourceId = this.fs.identity(source);
      const sourceParentId = this.fs.identity(parentPath(source));
      const targetId = this.fs.identity(target);
      const revert: (() => Promise<void>)[] = [];
      try {
        if (promote) await this.promote(target, folder, revert);
        await this.moveAndTrack(source, destination, sourceId, revert);
      } catch (error) {
        return this.rollback(revert, error);
      }
      const folderId = this.fs.identity(folder);
      const home = join(folder, parent.name);
      this.remember(async () => {
        this.assertHistoryIdentity(destination, sourceId);
        this.assertIdentity(parentPath(source), sourceParentId);
        this.assertIdentity(folder, folderId);
        if (promote) {
          this.assertHistoryIdentity(home, targetId);
          if (this.fs.children(folder).some(n => n.path !== destination && n.path !== home))
            throw new BranchError("changed", folder);
          available(this.fs, target);
        }
        const restore: (() => Promise<void>)[] = [];
        try {
          await this.moveAndTrack(destination, source, sourceId, restore);
          if (promote) {
            await this.moveAndTrack(home, target, targetId, restore);
            this.assertIdentity(folder, folderId);
            await this.fs.removeEmpty(folder);
          }
        } catch (error) {
          return this.rollback(restore, error);
        }
      });
    });
  }
  createHome(folder: string, expectedFolder?: object): Promise<string> {
    return this.serial(async () => {
      if (expectedFolder) this.assertIdentity(folder, expectedFolder);
      if (!folder || folder === "/" || this.fs.get(folder)?.kind !== "folder")
        throw new BranchError("missing", folder);
      const home = homeOf(this.fs, folder);
      if (home) return home.path;
      const path = join(folder, `${basename(folder)}.md`);
      available(this.fs, path);
      await this.fs.create(path, "");
      this.remember(async () => {
        if (
          this.fs.get(path)?.kind !== "file" ||
          (await this.fs.read(path)) !== ""
        )
          throw new BranchError("changed", path);
        await this.fs.trash(path);
      });
      return path;
    });
  }
  renameFolder(from: string, to: string, remember = true): Promise<void> {
    const folder = this.fs.identity(from);
    return this.serial(() => {
      if (folder) this.assertIdentity(from, folder);
      return this.moveFolder(from, to, remember);
    });
  }
  private async moveFolder(
    from: string,
    to: string,
    remember: boolean,
  ): Promise<void> {
    if (from === to) return;
    if (!from || from === "/" || this.fs.get(from)?.kind !== "folder")
      throw new BranchError("missing", from);
    if (!validName(basename(to)) || to.startsWith(`${from}/`))
      throw new BranchError("invalidName", to);
    const folder = this.fs.identity(from);
    available(this.fs, to, from);
    const home = homeOf(this.fs, from),
      nextHome = join(from, `${basename(to)}.md`);
    // Reserve the new home even if one does not yet exist, to avoid swallowing an unrelated child.
    available(this.fs, nextHome, home?.path);
    const undo: (() => Promise<void>)[] = [];
    try {
      if (home && home.path !== nextHome) {
        const homeId = this.fs.identity(home.path);
        await this.fs.rename(home.path, nextHome);
        undo.push(async () => {
          this.assertIdentity(from, folder);
          this.assertIdentity(nextHome, homeId);
          available(this.fs, home.path, nextHome);
          await this.fs.rename(nextHome, home.path);
        });
      }
      this.assertIdentity(from, folder);
      await this.fs.rename(from, to);
    } catch (e) {
      return this.rollback(undo, e);
    }
    if (remember) {
      this.remember(() => {
        this.assertIdentity(to, folder);
        return this.moveFolder(to, from, false);
      });
    }
  }
  followExternalRename(from: string, to: string): Promise<void> {
    return this.serial(async () => {
      if (basename(from) === basename(to) || this.fs.get(to)?.kind !== "folder")
        return;
      const oldHome = this.fs
        .children(to)
        .find(
          (n) => n.kind === "file" && equalName(n.name, `${basename(from)}.md`),
        );
      if (!oldHome) return;
      const destination = join(to, `${basename(to)}.md`);
      available(this.fs, destination, oldHome.path);
      if (oldHome.path !== destination)
        await this.fs.rename(oldHome.path, destination);
    });
  }
  deleteHome(path: string, confirmedFile: object): Promise<void> {
    const folder = parentPath(path);
    return this.serial(async () => {
      this.assertIdentity(path, confirmedFile);
      if (homeOf(this.fs, folder)?.path !== path) throw new BranchError("changed", path);
      const folderId = this.fs.identity(folder);
      const content = await this.fs.read(path);
      this.assertIdentity(path, confirmedFile);
      await this.fs.trash(path);
      this.remember(async () => {
        this.assertIdentity(folder, folderId);
        available(this.fs, path);
        const restored = await this.fs.create(path, content);
        this.restoredFrom.set(restored, this.restoredFrom.get(confirmedFile) ?? confirmedFile);
      });
    });
  }
  undo(): Promise<void> {
    return this.serial(async () => {
      const undo = this.history.at(-1);
      if (!undo) return;
      await undo();
      this.history.pop();
    });
  }
}
