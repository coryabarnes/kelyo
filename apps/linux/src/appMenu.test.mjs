import assert from "node:assert/strict";
import { test } from "node:test";
import { appMenuChoice, appMenuItems } from "./appMenu.ts";

const state = (overrides = {}) => ({
  checked: ["setAppearance:dark", "toggleFullUrl"],
  disabled: ["back", "togglePin:tile", "reopenClosedWindow"],
  titles: { bookmarkPage: "Edit Bookmark…" },
  profiles: [{ id: "p1", title: "Personal", current: true }, { id: "p2", title: "Work" }],
  windows: [{ id: "w2", title: "Docs" }],
  bookmarkFolders: [{ id: "bar", title: "Bookmarks Bar" }],
  recentBookmarks: [{ id: "b1", title: "Example", url: "https://example.com" }],
  bookmarksBar: [{ id: "f1", title: "Work", children: [{ id: "b2", title: "", url: "https://ardia.dev" }] }],
  otherBookmarks: [],
  recentlyClosed: [],
  recentlyClosedGroups: [],
  warnBeforeQuitting: false,
  extensions: [{ id: "ext", title: "uBlock", enabled: true }],
  ...overrides,
});
const top = (items, title) => items.find((item) => item.title === title);
const find = (items, id) => {
  for (const item of items) {
    if (item.id === id) return item;
    const nested = item.children && find(item.children, id);
    if (nested) return nested;
  }
};

test("the top-level menus run from File to Help, with History beside Bookmarks", () => {
  assert.deepEqual(appMenuItems(state()).map((item) => item.title), ["Ardia", "File", "Edit", "View", "History", "Bookmarks", "Tabs", "Extensions", "Window", "Help"]);
});

test("items carry the menu state's checks, disabled commands and titles", () => {
  const items = appMenuItems(state());
  assert.equal(find(items, "setAppearance:dark").checked, true);
  assert.equal(find(items, "setAppearance:light").checked, false);
  assert.equal(find(items, "toggleFullUrl").checked, true);
  assert.equal(find(items, "back").enabled, false);
  assert.equal(find(items, "forward").enabled, true);
  assert.equal(find(items, "togglePin:tile"), undefined);
  assert.equal(find(top(items, "Bookmarks").children, "bookmarkPage").title, "Edit Bookmark…");
  assert.equal(find(top(items, "Tabs").children, "moveTabToProfile:p1").checked, true);
  assert.equal(find(items, "openBookmark:b2").title, "https://ardia.dev");
  assert.equal(find(items, "addFolderToSidebar:f1").enabled, true);
  assert.equal(find(items, "openExtension:ext").title, "uBlock");
});

test("empty lists show a disabled placeholder and single profiles hide profile menus", () => {
  const items = appMenuItems(state({ profiles: [{ id: "p1", title: "Personal", current: true }] }));
  const history = top(items, "History").children;
  assert.deepEqual(history.at(-1), { id: "empty", title: "Empty", enabled: false });
  assert.equal(find(items, "menu:Profiles"), undefined);
});

test("items show the effective Linux shortcut", () => {
  const items = appMenuItems(state(), new Map([["newTab", { key: "t", modifiers: ["command", "function"] }]]));
  assert.deepEqual(find(items, "newTab"), { id: "newTab", title: "New Tab", enabled: true, checked: false, key: "t", modifiers: ["command"] });
});

test("choices resolve to commands or window actions and ignore structure rows", () => {
  assert.deepEqual(appMenuChoice("newTab"), { kind: "command", command: "newTab", arg: null });
  assert.deepEqual(appMenuChoice("openBookmark:a:b"), { kind: "command", command: "openBookmark", arg: "a:b" });
  assert.deepEqual(appMenuChoice("window:maximize"), { kind: "window", action: "maximize" });
  for (const id of ["menu:File", "header:Recent Bookmarks", "folder:f1", "empty", "window:quit"]) assert.equal(appMenuChoice(id), null);
});

test("a command the host can't carry out is left out of the menu instead of doing nothing", () => {
  assert.ok(find(appMenuItems(state()), "cast"));
  const items = appMenuItems(state(), new Map(), new Set(["cast"]));
  assert.equal(find(items, "cast"), undefined);
  assert.ok(find(top(items, "File").children, "print"));
});

const ids = (menu) => menu.children.map((item) => item.id ?? "---");

test("File holds new windows, private ones included, then reopen, close, save and print", () => {
  assert.deepEqual(ids(top(appMenuItems(state()), "File")), [
    "newTab", "newWindow", "newIncognitoWindow", "newLittleArdia", "---",
    "reopenClosedTab", "openFile", "---",
    "closeTab", "window:close", "---",
    "savePage", "print",
  ]);
});

test("History leads with Back and Forward, and Tabs no longer repeats them or the bookmark items", () => {
  const items = appMenuItems(state());
  assert.deepEqual(ids(top(items, "History")).slice(0, 2), ["back", "forward"]);
  const tabs = top(items, "Tabs").children;
  for (const id of ["back", "forward", "bookmarkPage", "menu:Add Bookmark to Folder"]) assert.equal(find(tabs, id), undefined, id);
  for (const id of ["cleanUpTabs", "closeAllTabs", "newTabInGroup"]) assert.ok(find(tabs, id), id);
});

test("rarely used commands leave the menu but every command still appears only once", () => {
  const items = appMenuItems(state());
  for (const id of ["emailPageLocation", "printWithSystemDialog", "useSelectionForFind", "jumpToSelection", "reopenClosedWindow"]) assert.equal(find(items, id), undefined, id);
  const seen = [];
  const walk = (list) => list.forEach((item) => { if (item.id && !item.children && !item.id.startsWith("header:") && item.id !== "empty") seen.push(item.id); if (item.children) walk(item.children); });
  walk(items);
  assert.deepEqual(seen.filter((id, i) => seen.indexOf(id) !== i), []);
  assert.ok(find(top(items, "Window").children, "toggleOpenLinksInLittleArdia"));
});
