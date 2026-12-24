# Sidebar Thread Details

A bb frontend plugin that replaces the sidebar thread list with richer rows.

- Pinned threads show their project and checked-out branch.
- Pin/unpin appears beside the overflow menu on row hover or keyboard focus.
- Projects and pinned threads can be dragged into a custom order.
- **Main & Sync** checks out `main` and pulls the latest changes for a project.
- Sidebar appearance settings control project, branch, root-thread, and
  child-thread colors, plus root-thread indentation.
- Search, keyboard navigation, split dragging, unread state, and native thread
  actions remain available.

Enable **Thread details** under **Settings → Appearance → Sidebar** after
installing the plugin.


## Sections from other plugins

Other plugins add sections above Pinned. A plugin offers them by registering a
discoverable RPC (`bb.rpc.register(contract, handlers, { experimental_discoverable: true })`)
named `sidebar-section.v1.get`; the sidebar finds every such plugin with
`experimental_discoverRpc` and draws what it returns:

```ts
// input: the sidebar's thread ids, at most 1000 per call
{ threadIds: string[] }
// output
{ sections: {
  id: string; title: string;
  order?: number;          // lower first, then by plugin id
  // Up to four header actions: in-app links (`path`) or window CustomEvents
  // (`event`, namespaced as "<plugin-id>:<action-name>").
  actions?: ({ label: string; icon?: string | null; path: string }
    | { label: string; icon?: string | null; event: string })[];
  links?: { id; label; path; icon?; badges?; children?: { id; label; path; icon?; badges? }[] }[];
  threads?: { threadId: string; badges?: Badge[]; activityAt?: number }[];
  // A row heading the threads it claims, such as an Envoy over its lanes
  groups?: { id; label; path; icon?; badges?;
             kind?: string;        // shown on the group row ("Envoy")
             threadKind?: string;  // tag on each grouped thread ("Lane")
             threads: { threadId; badges?; activityAt?;
                        // plain links beside the lane's project ("#123")
                        detailLinks?: { label (≤ 40); href: https URL; title? }[] }[] }[];
  reorderable?: boolean;   // links can be dragged
  hideable?: boolean;      // links can be hidden via sidebar-section.v1.setHidden
}[] }
// Badge: { label (≤ 40); tone?: neutral|info|success|warning|danger;
//          placement?: "title" | "meta"; href?: https URL; title?: tooltip }
```

A group draws its own row, linking to its page, with the threads it claims one
step in on a guide line. Each of those keeps its child threads one step further
in, so an Envoy, its lanes and their child threads read as three levels. A
group can fold its threads away. Groups can be dragged into an order kept on
this device; new groups start at the top. Grouped threads keep a stable order
by creation time (`createdAt` ascending) instead of reshuffling on activity.

Standalone claimed threads leave Pinned and Projects and keep their child
threads, sorted by latest activity across each thread and its descendants (the
threads' own timestamps, or a provider's `activityAt` when that is later: bb's
timestamps lag a running turn), with project and workspace context below the
title. Search matches badge labels too. A dragged link order goes to
the provider's `sidebar-section.v1.reorder` (`{ sectionId, ids }` → `{ ids }`).
A provider that fails or returns a malformed section loses only that section.
When a provider's data changes it calls this plugin's `refreshSections` RPC
(input `{}`) through `bb.sdk.plugins.callRpc`. Every open sidebar then refetches
that provider's sections only, folding a burst of calls into one request. A
call from anything but a plugin, or from a provider not seen yet, finds and
asks every provider again, as does **Refresh sections** in this plugin's settings.

The Sages plugin provides the **Sages** and **Envoys** sections this way. The
thread action menu uses BB's native controls, including deletion confirmation.
