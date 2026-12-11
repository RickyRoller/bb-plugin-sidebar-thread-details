import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import {
  useBbNavigate,
  experimental_useSidebarThreads,
  type PluginSidebarThread,
  type PluginThreadListProps,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import type { rpcContract } from "../server";
import type { Section, SectionGroup } from "../sections";
import { PinnedThreadsSection } from "./pinned-section";
import { PluginSection } from "./plugin-section";
import { SortableList, SortableListItem } from "./primitives";
import {
  CreateProjectDialog,
  ProjectGroup,
  ProjectsHeader,
  type ProjectCreationHost,
  type ProjectThreadGroup,
} from "./project-section";
import {
  AppearanceContext,
  SectionThreadContext,
  loadCollapsedProjects,
  saveCollapsedProjects,
  toggleSetItem,
  useAppearance,
  useSidebarSections,
  type Claim,
} from "./state";

function threadActivityAt(thread: PluginSidebarThread) {
  return Math.max(thread.updatedAt, thread.latestAttentionAt ?? 0);
}

export function SidebarThreadList({
  activeThreadId,
  onNavigate,
  searchQuery,
}: PluginThreadListProps) {
  const appearance = useAppearance();
  const { status, threads, projects } = experimental_useSidebarThreads();
  const sections = useSidebarSections(threads.map((thread) => thread.id));
  const navigate = useBbNavigate();
  const rpc = useRpc<typeof rpcContract>();
  // Each claimed thread's badges, and the section that claimed it first.
  const claims = useMemo(() => {
    const badges = new Map<string, Claim>();
    const sectionOf = new Map<string, string>();
    const activityAt = new Map<string, number>();
    for (const section of sections) {
      const key = `${section.pluginId}\u0000${section.id}`;
      const recordClaim = (
        entry: Section["threads"][number],
        group?: SectionGroup,
      ) => {
        if (sectionOf.has(entry.threadId)) return;
        sectionOf.set(entry.threadId, key);
        badges.set(entry.threadId, {
          badges: entry.badges,
          detailLinks: entry.detailLinks,
          ...(group ? { group: group.id } : {}),
        });
        if (entry.activityAt) activityAt.set(entry.threadId, entry.activityAt);
      };
      for (const group of section.groups) {
        for (const each of group.threads) recordClaim(each, group);
      }
      for (const each of section.threads) recordClaim(each);
    }
    return { badges, sectionOf, activityAt };
  }, [sections]);

  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createProjectBusy, setCreateProjectBusy] = useState(false);
  const [createProjectError, setCreateProjectError] = useState<string | null>(
    null,
  );
  const [projectCreationHosts, setProjectCreationHosts] = useState<
    ProjectCreationHost[]
  >([]);
  const [projectBranches, setProjectBranches] = useState<
    Record<string, string | null>
  >({});
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(
    loadCollapsedProjects,
  );
  const [orderedProjectIds, setOrderedProjectIds] = useState<string[]>([]);
  const projectOrderRequestId = useRef(0);

  const projectNames = useMemo(
    () => new Map(projects.map((project) => [project.id, project.name])),
    [projects],
  );

  // A claimed thread's descendants stay with it in its section.
  const claimOwners = useMemo(() => {
    const byId = new Map(threads.map((thread) => [thread.id, thread]));
    const owners = new Map<string, string>();
    for (const thread of threads) {
      let current: PluginSidebarThread | undefined = thread;
      const visited = new Set<string>();
      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        if (claims.sectionOf.has(current.id)) {
          owners.set(thread.id, current.id);
          break;
        }
        current = current.parentThreadId
          ? byId.get(current.parentThreadId)
          : undefined;
      }
    }
    return owners;
  }, [threads, claims]);

  const query = searchQuery.trim().toLocaleLowerCase();
  const projectIdsKey = useMemo(
    () => projects.map((project) => project.id).join("\u0000"),
    [projects],
  );

  useEffect(() => {
    let current = true;
    let inFlight = false;
    const projectIds = projectIdsKey ? projectIdsKey.split("\u0000") : [];
    if (!projectIds.length) {
      setProjectBranches({});
      return () => {
        current = false;
      };
    }

    const refresh = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const branches = await rpc.call("projectBranches", { projectIds });
        if (current) setProjectBranches(branches);
      } catch {
        // Keep the last known labels during a transient host/Git failure.
      } finally {
        inFlight = false;
      }
    };
    const refreshWhenVisible = () => {
      if (!document.hidden) void refresh();
    };

    void refresh();
    const interval = window.setInterval(refreshWhenVisible, 15_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      current = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [projectIdsKey, rpc]);

  const visibleThreads = useMemo(() => {
    if (!query) return threads;
    const matchedIds = new Set(
      threads
        .filter((thread) => {
          const project = projectNames.get(thread.projectId) ?? "";
          const title = thread.title ?? thread.titleFallback ?? "";
          const branch = thread.environment?.branchName ?? "";
          const claim = claims.badges.get(claimOwners.get(thread.id) ?? "");
          const badges = [
            ...(claim?.badges ?? []),
            ...(claim?.detailLinks ?? []),
          ]
            .map((badge) => badge.label)
            .join(" ");
          return `${title} ${project} ${branch} ${badges}`
            .toLocaleLowerCase()
            .includes(query);
        })
        .map((thread) => thread.id),
    );
    const byId = new Map(threads.map((thread) => [thread.id, thread]));
    for (const id of [...matchedIds]) {
      let parentId = byId.get(id)?.parentThreadId;
      const visited = new Set<string>([id]);
      while (parentId && byId.has(parentId) && !visited.has(parentId)) {
        visited.add(parentId);
        matchedIds.add(parentId);
        parentId = byId.get(parentId)?.parentThreadId;
      }
    }
    return threads.filter((thread) => matchedIds.has(thread.id));
  }, [projectNames, query, threads, claimOwners, claims]);

  const sectionGroups = useMemo(() => {
    const latest = new Map(claims.activityAt);
    for (const thread of threads) {
      const owner = claimOwners.get(thread.id);
      if (owner) {
        latest.set(
          owner,
          Math.max(latest.get(owner) ?? 0, threadActivityAt(thread)),
        );
      }
    }
    const children = new Map<string, PluginSidebarThread[]>();
    const roots: PluginSidebarThread[] = [];
    for (const thread of visibleThreads) {
      const owner = claimOwners.get(thread.id);
      if (!owner) continue;
      if (owner === thread.id) {
        roots.push(thread);
      } else {
        const group = children.get(owner) ?? [];
        group.push(thread);
        children.set(owner, group);
      }
    }
    roots.sort(
      (first, second) =>
        (latest.get(second.id) ?? 0) - (latest.get(first.id) ?? 0) ||
        second.createdAt - first.createdAt ||
        first.id.localeCompare(second.id),
    );
    for (const group of children.values()) {
      group.sort(
        (first, second) =>
          threadActivityAt(second) - threadActivityAt(first) ||
          first.id.localeCompare(second.id),
      );
    }
    const rootsBySection = new Map<string, PluginSidebarThread[]>();
    for (const root of roots) {
      const key = claims.sectionOf.get(root.id)!;
      const list = rootsBySection.get(key) ?? [];
      list.push(root);
      rootsBySection.set(key, list);
    }
    return { rootsBySection, children };
  }, [threads, visibleThreads, claimOwners, claims]);

  const ordinaryThreads = useMemo(
    () => visibleThreads.filter((thread) => !claimOwners.has(thread.id)),
    [visibleThreads, claimOwners],
  );
  const pinnedThreads = useMemo(
    () => ordinaryThreads.filter((thread) => thread.isPinned),
    [ordinaryThreads],
  );

  const projectGroups = useMemo(() => {
    const pinnedIds = new Set(pinnedThreads.map((thread) => thread.id));
    const unpinned = ordinaryThreads.filter(
      (thread) =>
        !thread.isPinned &&
        (!thread.parentThreadId || !pinnedIds.has(thread.parentThreadId)),
    );
    const knownProjectIds = new Set(projects.map((project) => project.id));
    const groups: ProjectThreadGroup[] = projects.flatMap((project) => {
      const projectThreads = unpinned.filter(
        (thread) => thread.projectId === project.id,
      );
      if (query && projectThreads.length === 0) return [];
      return [
        {
          id: project.id,
          name: project.name,
          branchName: projectBranches[project.id] ?? null,
          threads: projectThreads,
        },
      ];
    });
    const unknownThreads = unpinned.filter(
      (thread) => !knownProjectIds.has(thread.projectId),
    );
    if (unknownThreads.length) {
      groups.push({
        id: "unknown",
        name: "Unknown project",
        branchName: null,
        threads: unknownThreads,
      });
    }
    return groups;
  }, [pinnedThreads, projectBranches, projects, query, ordinaryThreads]);

  const projectGroupsById = new Map(
    projectGroups.map((group) => [group.id, group]),
  );
  const orderedProjectGroups = orderedProjectIds
    .flatMap((id) => projectGroupsById.get(id) ?? [])
    .concat(
      projectGroups.filter((group) => !orderedProjectIds.includes(group.id)),
    );

  useEffect(() => {
    setOrderedProjectIds(projects.map((project) => project.id));
  }, [projectIdsKey]);

  // bb keeps the personal project out of the project order: it can't move,
  // and naming it as a neighbor makes the server reject the move.
  const personalIds = new Set(
    projects
      .filter((project) => project.isPersonal)
      .map((project) => project.id),
  );
  const isSortableProject = (group: ProjectThreadGroup) =>
    group.id !== "unknown" && !personalIds.has(group.id);

  const reorderProject = async (event: DragEndEvent) => {
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || activeId === overId) return;

    const sortableGroups = orderedProjectGroups.filter(isSortableProject);
    const oldIndex = sortableGroups.findIndex((group) => group.id === activeId);
    const newIndex = sortableGroups.findIndex((group) => group.id === overId);
    if (oldIndex === -1 || newIndex === -1) return;

    const nextGroups = arrayMove(sortableGroups, oldIndex, newIndex);
    const movedIndex = nextGroups.findIndex((group) => group.id === activeId);
    const requestId = ++projectOrderRequestId.current;
    setOrderedProjectIds(nextGroups.map((group) => group.id));

    try {
      const result = await rpc.call("reorderProject", {
        projectId: activeId,
        previousProjectId: nextGroups[movedIndex - 1]?.id ?? null,
        nextProjectId: nextGroups[movedIndex + 1]?.id ?? null,
      });
      if (requestId === projectOrderRequestId.current) {
        setOrderedProjectIds(result.projectIds);
      }
    } catch {
      if (requestId === projectOrderRequestId.current) {
        setOrderedProjectIds(projects.map((project) => project.id));
        toast.error("Couldn’t reorder projects");
      }
    }
  };

  const openCreatedProject = (projectId: string) => {
    navigate.toCompose({ projectId, focusPrompt: true });
    onNavigate();
  };

  const chooseProjectFolder = async (hostId: string) => {
    if (createProjectBusy) return;
    setCreateProjectOpen(false);
    setCreateProjectBusy(true);
    setCreateProjectError(null);
    try {
      const { project } = await rpc.call("pickProjectFolder", { hostId });
      if (project) openCreatedProject(project.id);
    } catch (cause) {
      setCreateProjectError(
        cause instanceof Error ? cause.message : "Couldn’t add project.",
      );
      setCreateProjectOpen(true);
    } finally {
      setCreateProjectBusy(false);
    }
  };

  const startProjectCreation = async () => {
    if (createProjectBusy) return;
    setCreateProjectBusy(true);
    setCreateProjectError(null);
    try {
      const { hosts } = await rpc.call("projectCreationOptions", {});
      setProjectCreationHosts(hosts);
      if (hosts.length === 1) {
        const { project } = await rpc.call("pickProjectFolder", {
          hostId: hosts[0].id,
        });
        if (project) openCreatedProject(project.id);
      } else {
        setCreateProjectOpen(true);
      }
    } catch (cause) {
      setCreateProjectError(
        cause instanceof Error ? cause.message : "Couldn’t add project.",
      );
      setCreateProjectOpen(true);
    } finally {
      setCreateProjectBusy(false);
    }
  };

  if (status === "loading") {
    return (
      <div className="px-4 py-6 text-sm text-muted-foreground">
        Loading threads…
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="px-4 py-6 text-sm text-destructive">
        Couldn’t load threads.
      </div>
    );
  }

  const toggleProject = (projectId: string) => {
    setCollapsedProjects((current) => {
      const next = toggleSetItem(current, projectId);
      saveCollapsedProjects(next);
      return next;
    });
  };

  const renderProjectItem = (group: ProjectThreadGroup) => (
    <SortableListItem
      disabled={
        Boolean(query) ||
        !isSortableProject(group) ||
        projects.length - personalIds.size < 2
      }
      id={group.id}
      key={group.id}
    >
      <ProjectGroup
        activeThreadId={activeThreadId}
        collapsed={!query && collapsedProjects.has(group.id)}
        group={group}
        limitThreads={!query}
        onNavigate={onNavigate}
        onToggle={() => toggleProject(group.id)}
      />
    </SortableListItem>
  );

  const sortableProjectIds = orderedProjectGroups
    .filter(isSortableProject)
    .map((group) => group.id);

  return (
    <AppearanceContext.Provider value={appearance}>
      <SectionThreadContext.Provider value={claims.badges}>
        <div className="space-y-2 py-1">
          {sections.map((section) => {
            const sectionKey = `${section.pluginId}\u0000${section.id}`;
            return (
              <PluginSection
                key={sectionKey}
                section={section}
                activeThreadId={activeThreadId}
                onNavigate={onNavigate}
                roots={sectionGroups.rootsBySection.get(sectionKey) ?? []}
                childrenByRoot={sectionGroups.children}
                query={query}
                projectNames={projectNames}
                expandAll={Boolean(query)}
              />
            );
          })}
          {pinnedThreads.length ? (
            <PinnedThreadsSection
              activeThreadId={activeThreadId}
              allThreads={ordinaryThreads}
              expandAll={Boolean(query)}
              onNavigate={onNavigate}
              pinnedThreads={pinnedThreads}
              projectNames={projectNames}
            />
          ) : null}

          <section>
            <ProjectsHeader
              busy={createProjectBusy}
              onNewProject={() => void startProjectCreation()}
            />
            <SortableList
              items={sortableProjectIds}
              onDragEnd={(event) => void reorderProject(event)}
            >
              <div className="mt-1 space-y-2">
                {orderedProjectGroups.map(renderProjectItem)}
              </div>
            </SortableList>
          </section>

          {visibleThreads.length === 0 ? (
            <div className="px-4 py-3 text-sm text-muted-foreground">
              {query ? "No matching threads." : "No threads yet."}
            </div>
          ) : null}
        </div>
        <CreateProjectDialog
          busy={createProjectBusy}
          error={createProjectError}
          hosts={projectCreationHosts}
          onChoose={(hostId) => void chooseProjectFolder(hostId)}
          onOpenChange={setCreateProjectOpen}
          open={createProjectOpen}
        />
      </SectionThreadContext.Provider>
    </AppearanceContext.Provider>
  );
}
