import React, { act, useMemo } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { i18n } from "@/i18n/i18next";
import { RetainedPanelActivity } from "@/components/retained-panel";
import { ScreenSidebarFrame, ScreenSidebarProvider, useScreenSidebar } from "./screen-sidebar";
import { SidebarModeSlide } from "./mode-slide.web";
import { resolveSidebarView } from "./catalog";
import { SidebarViewFrame } from "./frame";
import { useSidebarViewSelection, type SidebarViewStorage } from "./selection";

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
let root: Root | null = null;
let container: HTMLDivElement | null = null;
let defaultRenders = 0;
function DefaultView() {
  defaultRenders++;
  return <div>Default sidebar</div>;
}
const workbench = { id: "dovspace-workbench/workbench", content: "PM workspace list" };
const custom = { id: "example/workspaces", content: "Stored plugin sidebar" };

interface SidebarProps {
  views: readonly { id: string; content: string }[];
  storage: SidebarViewStorage;
  catalogPending?: boolean;
}

function Sidebar({ storage, views, catalogPending = false }: SidebarProps) {
  const selection = useSidebarViewSelection(views, storage);
  const fallback = useMemo(() => <DefaultView />, []);
  const { state } = selection;
  const view = state.status === "ready" && views.find((entry) => entry.id === state.selection);
  return (
    <SidebarViewFrame selection={selection} fallback={fallback} catalogPending={catalogPending}>
      {view ? <div>{view.content}</div> : null}
    </SidebarViewFrame>
  );
}

async function showSidebar(props: SidebarProps) {
  if (!root) {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  }
  await act(async () =>
    root?.render(
      <QueryClientProvider client={client}>
        <Sidebar {...props} />
      </QueryClientProvider>,
    ),
  );
}

function preference(saved: string | null): SidebarViewStorage {
  const values = new Map<string, string>();
  if (saved !== null) values.set("sidebar.view", saved);
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
  };
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  defaultRenders = 0;
  client.clear();
});

const railPages = {
  left: <button type="button">Agent</button>,
  right: <button type="button">Projects</button>,
};

const ScreenHost = React.createContext("wrong host");
function TestScreen({ focused }: { focused: boolean }) {
  const { Sidebar: Directory, collapsed } = useScreenSidebar(focused);
  if (!Directory) return <span>Inline list</span>;
  return (
    <>
      {collapsed && <button type="button">Reopen</button>}
      <Directory>
        <ScreenHost.Consumer>{(host) => <button type="button">{host}</button>}</ScreenHost.Consumer>
      </Directory>
    </>
  );
}

it("slides the focused screen's own list into the rail, preserving its host and global selection", async () => {
  const rail = document.createElement("div");
  rail.style.cssText = "display:flex;flex-direction:column;width:320px;height:400px";
  document.body.appendChild(rail);
  container = rail;
  root = createRoot(rail);
  function render({ focused = true, visible = true, available = true, browsing = false } = {}) {
    act(() =>
      root?.render(
        <ScreenSidebarProvider visible={visible} available={available}>
          <ScreenSidebarFrame browsing={browsing}>{railPages.left}</ScreenSidebarFrame>
          <ScreenHost.Provider value="Team chats">
            <TestScreen focused={focused} />
          </ScreenHost.Provider>
        </ScreenSidebarProvider>,
      ),
    );
  }
  render({ focused: false });
  const original = rail.querySelector("button")!;
  expect(original.getBoundingClientRect().left).toBe(rail.getBoundingClientRect().left);
  render();
  const chats = rail.querySelector("[data-screen-sidebar] button")!;
  expect(chats.textContent).toBe("Team chats");
  expect(rail.innerText).not.toContain("Inline list");
  const [animation] = rail.getAnimations({ subtree: true });
  animation.pause();
  animation.currentTime = 60;
  expect(chats.getBoundingClientRect().left).toBeGreaterThan(rail.getBoundingClientRect().left);
  expect(original.closest("[inert]")).not.toBeNull();
  await act(async () => {
    animation.finish();
    await animation.finished;
  });
  expect(original.isConnected).toBe(false);
  render({ visible: false });
  expect(rail.innerText).toContain("Reopen");
  render({ browsing: true });
  expect(chats.closest("[inert][aria-hidden=true]")).not.toBeNull();
  render();
  expect(chats.closest("[inert]")).toBeNull();
  render({ focused: false });
  expect(chats.isConnected).toBe(false);
  expect(rail.innerText).toContain("Agent");
  render({ visible: false, available: false });
  expect(rail.querySelector("[data-screen-sidebar]")).toBeNull();
  expect(rail.innerText).toContain("Inline list");
});

function showRail(showAgent: boolean, active = true) {
  if (!container || !root) {
    container = document.createElement("div");
    container.style.cssText = "display:flex;flex-direction:column;width:300px;height:400px";
    document.body.appendChild(container);
    root = createRoot(container);
  }
  act(() => {
    root?.render(
      <RetainedPanelActivity active={active}>
        <SidebarModeSlide showLeft={showAgent} {...railPages} />
      </RetainedPanelActivity>,
    );
  });
  return container;
}

it("slides Agent in from the left and reverses without remounting either list", async () => {
  const rail = showRail(false);
  const projects = rail.querySelector("button");
  if (!projects) throw new Error("Projects did not mount");
  const start = projects.getBoundingClientRect().left;
  expect(rail.getAnimations({ subtree: true })).toHaveLength(0);
  expect(rail.innerText).toBe("Projects");

  showRail(true);
  const [forward] = rail.getAnimations({ subtree: true });
  forward.pause();
  forward.currentTime = 70;
  const agent = Array.from(rail.querySelectorAll("button")).find(
    (row) => row.textContent === "Agent",
  );
  if (!agent) throw new Error("Agent did not mount");
  const midway = projects.getBoundingClientRect().left;
  expect(midway).toBeGreaterThan(start);
  expect(agent.getBoundingClientRect().left).toBeLessThan(start);
  expect(projects.closest("[inert][aria-hidden=true]")).not.toBeNull();
  expect(agent.closest("[inert]")).toBeNull();

  showRail(false);
  const [reverse] = rail.getAnimations({ subtree: true });
  reverse.pause();
  expect(projects.getBoundingClientRect().left).toBeCloseTo(midway, 0);
  expect(agent.closest("[inert][aria-hidden=true]")).not.toBeNull();
  expect(projects.closest("[inert]")).toBeNull();
  await act(async () => {
    reverse.finish();
    await reverse.finished;
  });
  expect(projects.getBoundingClientRect().left).toBe(start);
  expect(projects.isConnected).toBe(true);
  expect(agent.isConnected).toBe(false);
});

it("releases the outgoing page when the drawer hides, without replaying on reopen", () => {
  const rail = showRail(true);
  expect(rail.getAnimations({ subtree: true })).toHaveLength(0);
  showRail(false);
  showRail(false, false);
  expect(rail.innerText).toBe("Projects");
  showRail(true, false);
  expect(rail.innerText).toBe("Agent");
  showRail(true);
  expect(rail.getAnimations({ subtree: true })).toHaveLength(0);
});

function deferredStorage() {
  let finishRead: (value: string) => void = () => {
    throw new Error("Read not started");
  };
  const read = new Promise<string>((resolve) => {
    finishRead = resolve;
  });
  const storage: SidebarViewStorage = { getItem: () => read, setItem: async () => {} };
  return { storage, finishRead };
}

it("never renders the default before a stored plugin selection is known", async () => {
  const { storage, finishRead } = deferredStorage();
  await showSidebar({ storage, views: [workbench, custom] });
  expect(defaultRenders).toBe(0);
  await act(async () => {
    finishRead("example/workspaces");
  });
  await expect.poll(() => container?.textContent).toContain("Stored plugin sidebar");
  expect(defaultRenders).toBe(0);
});

it("uses Workbench only while available on web and never saves that automatic choice", async () => {
  const storage = preference(null);
  await showSidebar({ storage, views: [custom] });
  await expect.element(page.getByText("Default sidebar")).toBeVisible();
  expect(page.getByRole("button", { name: "Workbench" }).elements()).toHaveLength(0);
  await showSidebar({ storage, views: [custom, workbench] });
  await expect.element(page.getByText(workbench.content)).toBeVisible();
  expect(await storage.getItem("sidebar.view")).toBeNull();
  await showSidebar({ storage, views: [] });
  await expect.element(page.getByText("Default sidebar")).toBeVisible();
});

it("keeps the native list as the initial choice on native platforms", () => {
  const views = [workbench];
  expect(resolveSidebarView({ saved: null, views, web: false }).selection).toBe("default");
  expect(resolveSidebarView({ saved: workbench.id, views, web: false }).selection).toBe(
    workbench.id,
  );
});

it("opens Workbench without the switch even after Development was saved", async () => {
  const storage = preference("default");
  await showSidebar({ storage, views: [workbench] });
  await expect.element(page.getByText(workbench.content)).toBeVisible();
  expect(defaultRenders).toBe(0);
  expect(page.getByRole("button", { name: /Development|Workbench/ }).elements()).toHaveLength(0);
  await showSidebar({ storage, views: [] });
  await expect.element(page.getByText("Default sidebar")).toBeVisible();
  await showSidebar({ storage, views: [workbench] });
  await expect.element(page.getByText(workbench.content)).toBeVisible();
});

it("does not flash Development when a saved default resolves before the host catalog", async () => {
  const storage = preference("default");
  await showSidebar({ storage, views: [], catalogPending: true });
  await expect.poll(() => client.isFetching()).toBe(0);
  expect(defaultRenders).toBe(0);
  await showSidebar({ storage, views: [workbench] });
  await expect.element(page.getByText(workbench.content)).toBeVisible();
  expect(defaultRenders).toBe(0);
});

it("uses Workbench until a previously chosen custom view reconnects", async () => {
  const storage = preference(custom.id);
  await showSidebar({ storage, views: [workbench] });
  await expect.element(page.getByText(workbench.content)).toBeVisible();
  await showSidebar({ storage, views: [workbench, custom] });
  await expect.element(page.getByText(custom.content)).toBeVisible();
});

it("does not expose the old list when preference storage fails with Workbench installed", async () => {
  const storage = preference(null);
  storage.getItem = async () => {
    throw new Error("Storage unavailable");
  };
  await showSidebar({ storage, views: [workbench] });
  await expect.element(page.getByText(workbench.content)).toBeVisible();
  expect(defaultRenders).toBe(0);
});

it("keeps local development accessible without Workbench and retries the stored choice", async () => {
  let unavailable = true;
  const storage: SidebarViewStorage = {
    ...preference(null),
    async getItem() {
      if (unavailable) throw new Error("Storage unavailable");
      return custom.id;
    },
  };
  await showSidebar({ storage, views: [custom] });
  await expect.element(page.getByText("Default sidebar")).toBeVisible();
  unavailable = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect.element(page.getByText(custom.content)).toBeVisible();
});
