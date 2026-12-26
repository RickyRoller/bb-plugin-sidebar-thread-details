import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost",
  pretendToBeVisual: true,
});
for (const name of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "Element",
  "Node",
  "NodeFilter",
  "MutationObserver",
  "CustomEvent",
  "Event",
  "MouseEvent",
  "DocumentFragment",
  "HTMLInputElement",
]) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: dom.window[name],
  });
}
globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(
  dom.window,
);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(
  dom.window,
);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, fireEvent, waitFor } = await import("@testing-library/react");
const { loadPluginApp, renderSlot } =
  await import("@get-bb/plugin-sdk/testing/app");
const { definePluginApp } = await import("@get-bb/plugin-sdk/app");
const definition = (await import("./app.tsx")).default;
const app = await loadPluginApp(definition);

/** An sdk.plugins stub where each provider id answers with `respond`. */
function sectionProviders(providers, calls = []) {
  return {
    experimental_discoverRpc: async ({ method }) =>
      Object.keys(providers).map((pluginId) => ({ pluginId, method })),
    callRpc: async (args) => {
      calls.push(args);
      return providers[args.pluginId](args);
    },
  };
}
const envoySection = (threads) => ({
  sections: [{ id: "envoys", title: "Envoys", order: 10, threads }],
});

test("A title badge stays on the first line, meta badges sit below, worktree context is visible unpinned, and native actions work", async () => {
  let deleted = false;
  const thread = {
    id: "thread-1",
    projectId: "project-1",
    title: "Fix saved-swap crash",
    titleFallback: null,
    parentThreadId: null,
    sectionId: null,
    status: "idle",
    isUnread: false,
    isPinned: false,
    pinnedAt: null,
    archivedAt: null,
    isArchived: false,
    isHidden: false,
    indicator: "none",
    activity: {},
    createdAt: 1,
    updatedAt: 1,
    href: "/projects/project-1/threads/thread-1",
    environment: {
      id: "env-1",
      name: null,
      branchName: "bb/fix",
      isWorktree: true,
      path: "/test/worktree",
    },
  };
  const slot = renderSlot(
    app.threadLists[0],
    { activeThreadId: null, onNavigate() {}, searchQuery: "" },
    {
      sidebarThreads: {
        status: "ready",
        threads: [thread],
        projects: [{ id: "project-1", name: "Web" }],
      },
      rpc: {
        getAppearance: () => ({}),
        projectBranches: () => ({}),
      },
      sdk: {
        plugins: sectionProviders({
          sages: () =>
            envoySection([
              {
                threadId: "thread-1",
                badges: [
                  {
                    label: "[APP-123]",
                    placement: "title",
                    href: "https://linear.app/acme/issue/APP-123",
                  },
                  {
                    label: "Server :8099",
                    tone: "success",
                    title: "Server running from /test/worktree",
                  },
                ],
              },
            ]),
        }),
      },
      threadActions: () => [
        {
          key: "bb--core/delete",
          pluginId: "bb--core",
          group: "danger",
          action: {
            label: "Delete…",
            run: async () => {
              deleted = true;
            },
          },
        },
      ],
    },
  );
  try {
    await waitFor(() => assert.ok(slot.queryByText("[APP-123]")));
    const issue = slot.getByText("[APP-123]");
    assert.equal(
      issue.getAttribute("href"),
      "https://linear.app/acme/issue/APP-123",
    );
    assert.ok(slot.queryByText("· BB worktree"));
    const row = slot.getByText("Fix saved-swap crash").closest('[role="link"]');
    assert.ok(row.contains(issue));
    const server = slot.getByText("Server :8099");
    assert.equal(server.getAttribute("href"), null);
    assert.equal(
      server.getAttribute("title"),
      "Server running from /test/worktree",
    );
    assert.ok(!issue.parentElement.contains(server));
    fireEvent.click(issue);
    assert.ok(
      !slot.inspection.navigateCalls.some((call) => call.method === "toThread"),
      JSON.stringify(slot.inspection.navigateCalls),
    );
    fireEvent.click(slot.getByText("Fix saved-swap crash"));
    assert.ok(
      slot.inspection.navigateCalls.some((call) => call.method === "toThread"),
    );
    fireEvent.click(
      document.querySelector(
        '[aria-label="More actions for Fix saved-swap crash"]',
      ),
    );
    fireEvent.click(slot.getByText("Delete…"));
    await waitFor(() => assert.equal(deleted, true));
  } finally {
    slot.lifecycle.unmount();
  }
});

test("Claimed threads own their pinned tasks and descendants, sort by latest task activity, and stay searchable by badge", async () => {
  const makeThread = (id, title, updatedAt, extra = {}) => ({
    id,
    title,
    updatedAt,
    createdAt: updatedAt,
    projectId: "project-1",
    titleFallback: null,
    parentThreadId: null,
    sectionId: null,
    status: "idle",
    isUnread: false,
    isPinned: false,
    pinnedAt: null,
    archivedAt: null,
    isArchived: false,
    isHidden: false,
    indicator: "none",
    activity: {},
    latestAttentionAt: updatedAt,
    href: `/projects/project-1/threads/${id}`,
    environment: null,
    ...extra,
  });
  const threads = [
    makeThread("envoy-b", "Second task", 200, {
      isPinned: true,
      status: "active",
    }),
    makeThread("ordinary", "Ordinary project chat", 900),
    makeThread("grandchild", "Deep worker", 350, { parentThreadId: "child" }),
    makeThread("envoy-a", "First task", 100),
    makeThread("child", "Task specialist", 300, {
      parentThreadId: "envoy-a",
      isPinned: true,
    }),
  ];
  const props = { activeThreadId: null, onNavigate() {}, searchQuery: "" };
  const slot = renderSlot(app.threadLists[0], props, {
    sidebarThreads: {
      status: "ready",
      threads,
      projects: [{ id: "project-1", name: "Web" }],
    },
    rpc: {
      getAppearance: () => ({}),
      projectBranches: () => ({}),
      pinnedThreadOrder: () => ({ threadIds: [] }),
    },
    sdk: {
      plugins: sectionProviders({
        sages: () =>
          envoySection([
            {
              threadId: "envoy-a",
              badges: [{ label: "[APP-123]", placement: "title" }],
            },
            { threadId: "envoy-b" },
          ]),
      }),
    },
  });
  const rootOrder = () =>
    [
      ...slot
        .getByRole("region", { name: "Envoys" })
        .querySelectorAll('[role="link"]'),
    ].map(
      (row) =>
        row.querySelector("[data-sidebar-thread-id]")?.dataset
          .sidebarThreadId ?? row.dataset.sidebarThreadId,
    );
  try {
    await waitFor(() => assert.ok(slot.queryByText("Envoys")));
    const section = slot.getByRole("region", { name: "Envoys" });
    assert.deepEqual(rootOrder(), ["envoy-a", "envoy-b"]);
    assert.equal(slot.queryByText("Pinned"), null);
    assert.equal(slot.getAllByText("First task").length, 1);
    assert.equal(slot.getAllByText("Second task").length, 1);
    assert.ok(!section.contains(slot.getByText("Ordinary project chat")));
    fireEvent.click(slot.getByText("2 children"));
    assert.ok(section.contains(slot.getByText("Deep worker")));
    assert.ok(section.contains(slot.getByText("Task specialist")));
    assert.equal(slot.getAllByText("Task specialist").length, 1);

    // The harness retains the fixture array. Publish a summary refresh after
    // changing it so the slot receives a fresh render of the host snapshot.
    threads[0] = { ...threads[0], updatedAt: 400, latestAttentionAt: 400 };
    await slot.behavior.emitRealtime("sections-refresh", {});
    await waitFor(() => assert.deepEqual(rootOrder(), ["envoy-b", "envoy-a"]));
    const { createElement } = await import("react");
    slot.lifecycle.rerender(
      createElement(app.threadLists[0].component, {
        ...props,
        searchQuery: "Deep worker",
      }),
    );
    assert.ok(slot.queryByText("First task"));
    assert.ok(slot.queryByText("Deep worker"));
    assert.equal(slot.queryByText("Second task"), null);
    assert.equal(slot.queryByText("Ordinary project chat"), null);
    slot.lifecycle.rerender(
      createElement(app.threadLists[0].component, {
        ...props,
        searchQuery: "APP-123",
      }),
    );
    assert.ok(slot.queryByText("First task"));
    assert.equal(slot.queryByText("Second task"), null);
  } finally {
    slot.lifecycle.unmount();
  }
});

test("Link sections render with nested links, skipping a malformed section and a failing provider", async () => {
  const calls = [];
  const slot = renderSlot(
    app.threadLists[0],
    { activeThreadId: null, onNavigate() {}, searchQuery: "" },
    {
      sidebarThreads: { status: "ready", threads: [], projects: [] },
      rpc: { getAppearance: () => ({}), projectBranches: () => ({}) },
      sdk: {
        plugins: sectionProviders(
          {
            broken: () => {
              throw new Error("down");
            },
            sages: ({ method, input }) =>
              method === "sidebar-section.v1.reorder"
                ? { ids: input.ids }
                : {
                    sections: [
                      { id: "bad", title: "" },
                      {
                        id: "sages",
                        title: "Sages",
                        reorderable: true,
                        links: [
                          {
                            id: "s1",
                            label: "Web sage",
                            path: "/plugins/sages/sages/s1",
                            children: [
                              {
                                id: "a1",
                                label: "Swap acolyte",
                                path: "/plugins/sages/sages/a1",
                              },
                            ],
                          },
                          {
                            id: "s2",
                            label: "Infra sage",
                            path: "/plugins/sages/sages/s2",
                          },
                        ],
                      },
                    ],
                  },
          },
          calls,
        ),
      },
    },
  );
  try {
    await waitFor(() => assert.ok(slot.queryByText("Web sage")));
    const section = slot.getByRole("region", { name: "Sages" });
    assert.ok(section.contains(slot.getByText("Swap acolyte")));
    assert.equal(
      slot.getByText("Infra sage").closest("a").getAttribute("href"),
      "http://localhost/plugins/sages/sages/s2",
    );
    assert.ok(
      calls.some(
        (call) =>
          call.pluginId === "broken" &&
          call.method === "sidebar-section.v1.get",
      ),
    );
  } finally {
    slot.lifecycle.unmount();
  }
});

test("A provider's refresh refetches only its sections, and its activityAt reorders claimed threads", async () => {
  const calls = [];
  let newest = "b";
  const thread = (id, updatedAt) => ({
    id, title: `Task ${id}`, updatedAt, createdAt: updatedAt, latestAttentionAt: updatedAt,
    projectId: "p", titleFallback: null, parentThreadId: null, sectionId: null, status: "idle",
    isUnread: false, isPinned: false, pinnedAt: null, archivedAt: null, isArchived: false,
    isHidden: false, indicator: "none", activity: {}, href: `/t/${id}`, environment: null,
  });
  const slot = renderSlot(
    app.threadLists[0],
    { activeThreadId: null, onNavigate() {}, searchQuery: "" },
    {
      sidebarThreads: { status: "ready", threads: [thread("a", 100), thread("b", 200)], projects: [{ id: "p", name: "P" }] },
      rpc: { getAppearance: () => ({}), projectBranches: () => ({}) },
      sdk: {
        plugins: sectionProviders(
          {
            sages: () => envoySection([
              { threadId: "a", activityAt: newest === "a" ? 9_000 : null },
              { threadId: "b" },
            ]),
            other: () => ({ sections: [{ id: "x", title: "Other", links: [{ id: "l", label: "Link", path: "/x" }] }] }),
          },
          calls,
        ),
      },
    },
  );
  const order = () =>
    [...slot.getByRole("region", { name: "Envoys" }).querySelectorAll("[data-sidebar-thread-id]")]
      .map((row) => row.dataset.sidebarThreadId);
  try {
    await waitFor(() => assert.deepEqual(order(), ["b", "a"]));
    assert.ok(slot.queryByText("Link"));
    const count = (pluginId) => calls.filter((c) => c.pluginId === pluginId).length;
    const [sagesBefore, otherBefore] = [count("sages"), count("other")];
    newest = "a";
    await slot.behavior.emitRealtime("sections-refresh", { pluginId: "sages" });
    await slot.behavior.emitRealtime("sections-refresh", { pluginId: "sages" });
    await waitFor(() => assert.deepEqual(order(), ["a", "b"]));
    assert.equal(count("sages"), sagesBefore + 1);
    assert.equal(count("other"), otherBefore);
    assert.ok(slot.queryByText("Link"));
  } finally {
    slot.lifecycle.unmount();
  }
});

test("A group row heads the threads it claims: an Envoy over its lanes, each lane over its own children", async () => {
  const base = {
    projectId: "project-1",
    titleFallback: null,
    sectionId: null,
    status: "idle",
    isUnread: false,
    isPinned: false,
    pinnedAt: null,
    archivedAt: null,
    isArchived: false,
    isHidden: false,
    indicator: "none",
    activity: {},
    createdAt: 1,
    updatedAt: 1,
    environment: { id: "env-1", name: null, branchName: "bb/x", isWorktree: true, path: "/w" },
  };
  const thread = (id, title, parentThreadId = null) => ({
    ...base,
    id,
    title,
    parentThreadId,
    href: `/projects/project-1/threads/${id}`,
  });
  const slot = renderSlot(
    app.threadLists[0],
    { activeThreadId: null, onNavigate() {}, searchQuery: "" },
    {
      sidebarThreads: {
        status: "ready",
        threads: [
          thread("lane-1", "Theme tokens"),
          thread("worker-1", "device-validator run", "lane-1"),
          thread("plain", "Unrelated work"),
        ],
        projects: [{ id: "project-1", name: "Web" }],
      },
      rpc: { getAppearance: () => ({}), projectBranches: () => ({}) },
      sdk: {
        plugins: sectionProviders({
          sages: () => ({
            sections: [
              {
                id: "envoys",
                title: "Envoys",
                groups: [
                  {
                    id: "envoy-1",
                    label: "Dark mode",
                    path: "/plugins/sages/sages/chat-1",
                    icon: null,
                    kind: "Envoy",
                    threadKind: "Lane",
                    badges: [{ label: "[APP-4738]", placement: "title" }],
                    threads: [
                      {
                        threadId: "lane-1",
                        badges: [],
                        detailLinks: [
                          { label: "#46432", href: "https://github.com/acme/web/pull/46432", title: "acme/web#46432" },
                        ],
                      },
                    ],
                  },
                  {
                    id: "envoy-2",
                    label: "Fresh Envoy",
                    path: "/plugins/sages/sages/chat-2",
                    kind: "Envoy",
                    threadKind: "Lane",
                    threads: [],
                  },
                ],
              },
            ],
          }),
        }),
      },
      threadActions: () => [],
    },
  );
  try {
    await waitFor(() => assert.ok(slot.queryByText("Dark mode")));
    const envoyLink = slot.getByText("Dark mode").closest("a");
    assert.ok(envoyLink.href.endsWith("/plugins/sages/sages/chat-1"));
    assert.ok(slot.queryByText("[APP-4738]"));
    assert.ok(slot.queryByText("· 1 lane"));
    assert.ok(slot.queryByText("· No lanes yet"));
    // The lane row sits under the Envoy, in the section, with no kind tag or
    // workspace label (every lane is a worktree).
    const lane = slot.getByText("Theme tokens");
    const laneRow = lane.closest("[data-sidebar-thread-id]");
    assert.ok(!laneRow.textContent.includes("Lane"));
    assert.ok(!laneRow.textContent.includes("BB worktree"));
    // A lane's PRs sit beside its project as plain links of their own.
    const pr = slot.getByText("#46432").closest("a");
    assert.equal(pr.getAttribute("href"), "https://github.com/acme/web/pull/46432");
    assert.equal(pr.title, "acme/web#46432");
    assert.ok(laneRow.contains(pr));
    const envoys = slot.getByLabelText("Envoys");
    assert.ok(envoys.contains(lane));
    assert.ok(!envoys.textContent.includes("Unrelated work"));
    // Its child threads stay with it, one level further in.
    assert.ok(envoys.textContent.includes("1 children"));
    // The group folds its lanes away.
    fireEvent.click(slot.getByLabelText("Hide Dark mode's lanes"));
    assert.equal(slot.queryByText("Theme tokens"), null);
  } finally {
    slot.lifecycle.unmount();
  }
});

test("Grouped lanes keep creation order when later lanes have newer activity", async () => {
  const makeThread = (id, title, createdAt, updatedAt, extra = {}) => ({
    id,
    title,
    createdAt,
    updatedAt,
    latestAttentionAt: updatedAt,
    projectId: "project-1",
    titleFallback: null,
    parentThreadId: null,
    sectionId: null,
    status: "idle",
    isUnread: false,
    isPinned: false,
    pinnedAt: null,
    archivedAt: null,
    isArchived: false,
    isHidden: false,
    indicator: "none",
    activity: {},
    href: `/projects/project-1/threads/${id}`,
    environment: {
      id: `env-${id}`,
      name: null,
      branchName: `bb/${id}`,
      isWorktree: true,
      path: `/w/${id}`,
    },
    ...extra,
  });
  const threads = [
    makeThread("lane-first", "Wallet lane", 100, 150),
    makeThread("lane-second", "Backend lane", 200, 900, { status: "active" }),
    makeThread("lane-second-child", "Validator run", 250, 950, {
      parentThreadId: "lane-second",
      status: "active",
    }),
    makeThread("lane-third", "Infra lane", 300, 100),
    makeThread("standalone-older", "Old standalone", 50, 100),
    makeThread("standalone-newer", "Active standalone", 60, 800),
  ];
  const envoyGroup = {
    id: "envoy-1",
    label: "Checkout flow",
    path: "/plugins/sages/sages/chat-1",
    kind: "Envoy",
    threadKind: "Lane",
    threads: [
      { threadId: "lane-third", activityAt: 9999 },
      { threadId: "lane-second", activityAt: 5000 },
      { threadId: "lane-first", activityAt: 100 },
    ],
  };
  const envoysPayload = {
    sections: [
      {
        id: "envoys",
        title: "Envoys",
        groups: [envoyGroup],
        threads: [
          { threadId: "standalone-older" },
          { threadId: "standalone-newer" },
        ],
      },
    ],
  };
  const rpcStubs = {
    getAppearance: () => ({}),
    projectBranches: () => ({}),
  };
  const slot = renderSlot(
    app.threadLists[0],
    { activeThreadId: null, onNavigate() {}, searchQuery: "" },
    {
      sidebarThreads: {
        status: "ready",
        threads,
        projects: [{ id: "project-1", name: "Web" }],
      },
      rpc: rpcStubs,
      sdk: { plugins: sectionProviders({ sages: () => envoysPayload }) },
      threadActions: () => [],
    },
  );
  const renderedThreadIds = () =>
    [
      ...slot
        .getByRole("region", { name: "Envoys" })
        .querySelectorAll("[data-sidebar-thread-id]"),
    ].map((row) => row.dataset.sidebarThreadId);
  try {
    await waitFor(() => assert.ok(slot.queryByText("Checkout flow")));
    assert.deepEqual(renderedThreadIds(), [
      "lane-first",
      "lane-second",
      "lane-third",
      "standalone-newer",
      "standalone-older",
    ]);

    // Updating the last lane's activity must not move it ahead of earlier lanes.
    threads[3] = {
      ...threads[3],
      updatedAt: 5000,
      latestAttentionAt: 5000,
      status: "active",
    };
    await slot.behavior.emitRealtime("sections-refresh", {});
    await waitFor(() =>
      assert.deepEqual(renderedThreadIds(), [
        "lane-first",
        "lane-second",
        "lane-third",
        "standalone-newer",
        "standalone-older",
      ]),
    );
  } finally {
    slot.lifecycle.unmount();
  }
});

const headerRpc = {
  getAppearance: () => ({}),
  projectBranches: () => ({}),
};

test("Header actions stay beside the group toggle and remain available during search", async () => {
  const thread = (id, title) => ({
    id,
    title,
    projectId: "project-1",
    titleFallback: null,
    parentThreadId: null,
    sectionId: null,
    status: "idle",
    isUnread: false,
    isPinned: false,
    pinnedAt: null,
    archivedAt: null,
    isArchived: false,
    isHidden: false,
    indicator: "none",
    activity: {},
    createdAt: 1,
    updatedAt: 1,
    href: `/projects/project-1/threads/${id}`,
    environment: {
      id: `env-${id}`, name: null, branchName: `bb/${id}`, isWorktree: true, path: `/w/${id}`,
    },
  });
  const envoy = (id, label, laneIds) => ({
    id,
    label,
    path: `/plugins/sages/sages/${id}`,
    kind: "Envoy",
    threadKind: "Lane",
    threads: laneIds.map((threadId) => ({ threadId })),
  });
  const props = { activeThreadId: null, onNavigate() {}, searchQuery: "" };
  const slot = renderSlot(app.threadLists[0], props, {
    sidebarThreads: {
      status: "ready",
      threads: [thread("lane-a", "Alpha lane"), thread("lane-b", "Beta lane")],
      projects: [{ id: "project-1", name: "Web" }],
    },
    rpc: headerRpc,
    sdk: {
      plugins: sectionProviders({
        sages: () => ({
          sections: [
            {
              id: "envoys",
              title: "Envoys",
              order: 10,
              actions: [{ label: "Add group", event: "sages:add-group" }],
              groups: [
                envoy("envoy-a", "Alpha envoy", ["lane-a"]),
                envoy("envoy-b", "Beta envoy", ["lane-b"]),
                envoy("envoy-c", "Empty envoy", []),
              ],
            },
            {
              id: "empty-envoys",
              title: "Idle",
              order: 20,
              groups: [envoy("envoy-d", "Idle envoy", [])],
            },
            {
              id: "sages",
              title: "Sages",
              order: 30,
              links: [{ id: "s1", label: "Web sage", path: "/plugins/sages/sages/s1" }],
            },
          ],
        }),
      }),
    },
    threadActions: () => [],
  });
  const lanesShown = () => [
    Boolean(slot.queryByText("Alpha lane")),
    Boolean(slot.queryByText("Beta lane")),
  ];
  try {
    await waitFor(() => assert.ok(slot.queryByText("Web sage")));
    await waitFor(() => assert.ok(slot.queryByText("Idle envoy")));
    // Only the section with lanes to fold gets the header control.
    assert.equal(slot.queryByLabelText("Collapse all Idle"), null);
    assert.equal(slot.queryByLabelText("Collapse all Sages"), null);
    assert.equal(slot.queryByLabelText("Expand all Sages"), null);

    const collapse = slot.getByLabelText("Collapse all Envoys");
    const add = slot.getByLabelText("Add group");
    assert.equal(collapse.nextElementSibling, add);
    fireEvent.click(collapse);
    assert.deepEqual(lanesShown(), [false, false]);
    assert.equal(slot.queryByLabelText("Collapse all Envoys"), null);
    const expand = slot.getByLabelText("Expand all Envoys");
    assert.equal(expand.title, "Expand all Envoys");
    assert.equal(expand.nextElementSibling, add);

    fireEvent.click(expand);
    assert.deepEqual(lanesShown(), [true, true]);

    // One group folded by hand still leaves the header on Collapse all.
    fireEvent.click(slot.getByLabelText("Hide Alpha envoy's lanes"));
    assert.deepEqual(lanesShown(), [false, true]);
    fireEvent.click(slot.getByLabelText("Collapse all Envoys"));
    assert.deepEqual(lanesShown(), [false, false]);
    assert.ok(slot.getByLabelText("Expand all Envoys"));

    // A search forces every group open, so the control goes away.
    const { createElement } = await import("react");
    slot.lifecycle.rerender(
      createElement(app.threadLists[0].component, { ...props, searchQuery: "lane" }),
    );
    await waitFor(() => assert.deepEqual(lanesShown(), [true, true]));
    assert.equal(slot.queryByLabelText(/^(Expand|Collapse) all Envoys$/), null);
    assert.ok(slot.getByLabelText("Add group"));
  } finally {
    slot.lifecycle.unmount();
  }
});

test("An empty section offers its header action outside search and dispatches on window", async () => {
  const { createElement } = await import("react");
  const props = { activeThreadId: null, onNavigate() {}, searchQuery: "" };
  const action = { label: "New list", event: "lists:new-list" };
  const section = { id: "lists", title: "Lists", actions: [action] };
  const slot = renderSlot(app.threadLists[0], props, {
    sidebarThreads: { status: "ready", threads: [], projects: [] },
    rpc: headerRpc,
    sdk: { plugins: sectionProviders({ lists: () => ({ sections: [section] }) }) },
    threadActions: () => [],
  });
  const events = [];
  const record = (event) => events.push(event);
  window.addEventListener(action.event, record);
  try {
    const button = await slot.findByLabelText(action.label);
    assert.ok(slot.getByText(section.title));
    fireEvent.click(button);
    assert.equal(events.length, 1);
    assert.ok(events[0] instanceof CustomEvent);

    slot.lifecycle.rerender(
      createElement(app.threadLists[0].component, { ...props, searchQuery: "missing" }),
    );
    await waitFor(() => assert.equal(slot.queryByLabelText(action.label), null));
    assert.equal(slot.queryByText(section.title), null);
  } finally {
    window.removeEventListener(action.event, record);
    slot.lifecycle.unmount();
  }
});

test("mergeSections keeps the first page of valid provider actions, up to four", async () => {
  const { mergeSections } = await import("./sections.ts");
  const page = (actions) => ({ sections: [{ id: "lists", title: "Lists", actions }] });
  const add = { label: "New list", event: "lists:new-list" };
  const link = { label: "All lists", path: "/plugins/lists" };
  const invalid = [
    null,
    { ...add, label: "" },
    { ...add, event: "lists:bad:name" },
    { ...add, event: "lists-extra:new-list" },
    { label: "Bad path", path: "relative/path" },
  ];
  const [section] = mergeSections("lists", [
    page(invalid),
    page([...invalid, link, add]),
    page([{ ...add, event: "lists:other" }]),
  ]);
  assert.deepEqual(section.actions, [link, add]);

  const actions = Array.from({ length: 5 }, (_, index) => ({
    label: `Action ${index}`,
    event: `lists:action-${index}`,
  }));
  const [limited] = mergeSections("lists", [page(actions)]);
  assert.deepEqual(limited.actions, actions.slice(0, 4));
});

test("mergeSections keeps valid detail links, defaults them to [] and drops malformed ones", async () => {
  const { mergeSections } = await import("./sections.ts");
  const pr = { label: "#1", href: "https://github.com/acme/web/pull/1", title: "acme/web#1" };
  const [section] = mergeSections("sages", [
    {
      sections: [
        {
          id: "envoys",
          title: "Envoys",
          threads: [{ threadId: "old" }],
          groups: [
            {
              id: "g",
              label: "G",
              path: "/g",
              threads: [
                {
                  threadId: "lane",
                  detailLinks: [
                    pr,
                    { label: "#2", href: "http://github.com/acme/web/pull/2" },
                    { label: "", href: "https://github.com/acme/web/pull/3" },
                    { label: "#4", href: "not a url" },
                    { label: "#5", href: "https://github.com/acme/web/pull/5" },
                  ],
                },
                { threadId: "lane-bad", detailLinks: "nope" },
              ],
            },
          ],
        },
      ],
    },
  ]);
  assert.deepEqual(section.threads[0].detailLinks, []);
  const [lane, laneBad] = section.groups[0].threads;
  assert.deepEqual(lane.detailLinks, [
    pr,
    { label: "#5", href: "https://github.com/acme/web/pull/5" },
  ]);
  assert.deepEqual(laneBad.detailLinks, []);
});

test("A hideable link section hides links, shows visibility controls and header actions, and stays visible when all links are hidden", async () => {
  let hiddenIds = ["sage-2"];
  const calls = [];
  const slot = renderSlot(
    app.threadLists[0],
    { activeThreadId: null, onNavigate() {}, searchQuery: "" },
    {
      sidebarThreads: {
        status: "ready",
        threads: [],
        projects: [],
      },
      rpc: { getAppearance: () => ({}), projectBranches: () => ({}) },
      sdk: {
        plugins: sectionProviders(
          {
            sages: ({ method, input }) => {
              if (method === "sidebar-section.v1.setHidden") {
                hiddenIds = input.hiddenIds;
                return { hiddenIds };
              }
              return {
                sections: [
                  {
                    id: "sages",
                    title: "Sages",
                    order: 0,
                    reorderable: true,
                    hideable: true,
                    actions: [
                      {
                        label: "New sage",
                        path: "/plugins/sages/sages",
                        icon: "Plus",
                      },
                    ],
                    links: [
                      {
                        id: "sage-1",
                        label: "Dev Tooling",
                        path: "/plugins/sages/sages/sage-1",
                        hidden: hiddenIds.includes("sage-1"),
                      },
                      {
                        id: "sage-2",
                        label: "Design",
                        path: "/plugins/sages/sages/sage-2",
                        hidden: hiddenIds.includes("sage-2"),
                      },
                    ],
                  },
                ],
              };
            },
          },
          calls,
        ),
      },
    },
  );
  try {
    await waitFor(() => assert.ok(slot.queryByText("Dev Tooling")));
    // Hidden sage is not in the list; New sage action link is in the header.
    assert.equal(slot.queryByText("Design"), null);
    const newSageLink = slot.getByLabelText("New sage");
    assert.equal(
      newSageLink.getAttribute("href"),
      "http://localhost/plugins/sages/sages",
    );
    // The hidden count indicator stays hover-only until the menu is opened.
    const visibilityButton = slot.getByLabelText("Manage sages visibility");
    assert.match(visibilityButton.className, /\bmd:opacity-0\b/);

    // Hide the remaining visible sage via its row button: section header stays visible.
    fireEvent.click(slot.getByLabelText("Hide Dev Tooling"));
    await waitFor(() => assert.equal(slot.queryByText("Dev Tooling"), null));
    assert.ok(slot.getByRole("region", { name: "Sages" }));
    assert.ok(slot.getByLabelText("New sage"));

    // Open visibility popover from the header to see all sages and unhide Design.
    fireEvent.click(visibilityButton);
    assert.doesNotMatch(visibilityButton.className, /\bmd:opacity-0\b/);
    const menu = slot.getByRole("menu", { name: "Sages visibility" });
    assert.ok(menu.textContent.includes("Dev Tooling"));
    assert.ok(menu.textContent.includes("Design"));

    fireEvent.click(slot.getByRole("menuitemcheckbox", { name: "Design" }));
    await waitFor(() =>
      assert.ok(
        slot
          .getByRole("region", { name: "Sages" })
          .querySelector('a[href="http://localhost/plugins/sages/sages/sage-2"]'),
      ),
    );

    // Show all restores Dev Tooling too.
    fireEvent.click(slot.getByText("Show all"));
    await waitFor(() =>
      assert.ok(
        slot
          .getByRole("region", { name: "Sages" })
          .querySelector('a[href="http://localhost/plugins/sages/sages/sage-1"]'),
      ),
    );
    const visibilityCalls = calls.filter(
      (call) => call.method === "sidebar-section.v1.setHidden",
    );
    assert.equal(visibilityCalls.length, 3);
    assert.deepEqual(visibilityCalls.at(-1).input, {
      sectionId: "sages",
      hiddenIds: [],
    });
  } finally {
    slot.lifecycle.unmount();
  }
});

test("Dragging a sortable section link prevents the post-drop click from triggering a full page reload", async () => {
  let navigations = 0;
  const slot = renderSlot(
    app.threadLists[0],
    {
      activeThreadId: null,
      onNavigate() {
        navigations += 1;
      },
      searchQuery: "",
    },
    {
      sidebarThreads: {
        status: "ready",
        threads: [],
        projects: [],
      },
      rpc: { getAppearance: () => ({}), projectBranches: () => ({}) },
      sdk: {
        plugins: sectionProviders({
          sages: () => ({
            sections: [
              {
                id: "sages",
                title: "Sages",
                order: 0,
                reorderable: true,
                hideable: true,
                links: [
                  {
                    id: "sage-1",
                    label: "Dev Tooling",
                    path: "/plugins/sages/sages/sage-1",
                  },
                  {
                    id: "sage-2",
                    label: "Design",
                    path: "/plugins/sages/sages/sage-2",
                  },
                ],
              },
            ],
          }),
        }),
      },
    },
  );
  try {
    await waitFor(() => assert.ok(slot.queryByText("Dev Tooling")));
    const link = slot.getByText("Dev Tooling").closest("a");
    assert.ok(link);
    assert.equal(link.getAttribute("draggable"), "false");

    // Drag past MouseSensor's 4px activation distance, then release and fire
    // the synthetic post-mouseup click that browsers dispatch on the <a>.
    fireEvent.mouseDown(link, { button: 0, clientX: 20, clientY: 20 });
    fireEvent.mouseMove(document, { clientX: 20, clientY: 60 });
    fireEvent.mouseUp(document, { clientX: 20, clientY: 60 });

    const postDropClick = new window.MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
    });
    const notCanceled = link.dispatchEvent(postDropClick);
    assert.equal(notCanceled, false);
    assert.equal(postDropClick.defaultPrevented, true);
    assert.equal(navigations, 0);

    // Wait for @dnd-kit's 50ms post-drag document click guard to clear, then
    // verify a normal click still navigates as expected.
    await new Promise((resolve) => setTimeout(resolve, 75));
    const normalClick = new window.MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
    });
    link.dispatchEvent(normalClick);
    assert.equal(navigations, 1);
  } finally {
    slot.lifecycle.unmount();
  }
});
