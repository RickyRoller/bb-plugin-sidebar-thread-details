import { useContext, useEffect, useRef, useState } from "react";
import {
  useBbNavigate,
  type PluginSidebarThread,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import type { rpcContract } from "../server";
import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog";
import {
  BranchIcon,
  ChevronIcon,
  MenuButton,
  MoreIcon,
  NewProjectIcon,
  NewThreadIcon,
} from "./primitives";
import { AppearanceContext, toggleSetItem } from "./state";
import { ThreadBlock } from "./thread-rows";

export interface ProjectThreadGroup {
  id: string;
  name: string;
  branchName: string | null;
  threads: readonly PluginSidebarThread[];
}

export interface ProjectCreationHost {
  id: string;
  name: string;
}

export function CreateProjectDialog({
  busy,
  error,
  hosts,
  onChoose,
  onOpenChange,
  open,
}: {
  busy: boolean;
  error: string | null;
  hosts: readonly ProjectCreationHost[];
  onChoose: (hostId: string) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const [hostId, setHostId] = useState("");

  useEffect(() => {
    if (!open) return;
    setHostId((selected) =>
      hosts.some((host) => host.id === selected)
        ? selected
        : (hosts[0]?.id ?? ""),
    );
  }, [hosts, open]);

  const handleChoose = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hostId || busy) return;
    onChoose(hostId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add project</DialogTitle>
          <DialogDescription>
            Choose the machine that contains the project, then select its
            folder.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleChoose}>
          {hosts.length ? (
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Machine</span>
              <select
                className={
                  "flex h-9 w-full rounded-md border border-input bg-background px-3 " +
                  "text-sm outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
                }
                disabled={busy}
                onChange={(event) => setHostId(event.target.value)}
                value={hostId}
              >
                {hosts.map((host) => (
                  <option key={host.id} value={host.id}>
                    {host.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {hosts.length === 0 && !error ? (
            <p className="text-sm text-muted-foreground">
              No machine is online. Start one to add a project.
            </p>
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button
              disabled={busy}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={busy || !hostId} type="submit">
              {busy ? "Opening…" : "Choose project folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectsHeader({
  busy,
  onNewProject,
}: {
  busy: boolean;
  onNewProject: () => void;
}) {
  const headerClass =
    "group/projects mx-2 flex min-w-0 items-center rounded-md px-2.5 py-1 text-xs " +
    "font-medium text-muted-foreground transition-colors hover:bg-accent/50 focus-within:bg-accent/50";
  const addButtonClass =
    "grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 " +
    "transition-opacity hover:bg-background hover:text-foreground focus:opacity-100 " +
    "focus-visible:ring-2 focus-visible:ring-ring group-hover/projects:opacity-100 " +
    "group-focus-within/projects:opacity-100";

  return (
    <div className={headerClass}>
      <span className="min-w-0 flex-1 truncate">Projects</span>
      <button
        aria-label="New project"
        className={addButtonClass}
        disabled={busy}
        onClick={onNewProject}
        title="New project"
        type="button"
      >
        <NewProjectIcon />
      </button>
    </div>
  );
}

export function ProjectGroup({
  activeThreadId,
  collapsed,
  group,
  limitThreads,
  onNavigate,
  onToggle,
}: {
  activeThreadId: string | null;
  collapsed: boolean;
  group: ProjectThreadGroup;
  limitThreads: boolean;
  onNavigate: () => void;
  onToggle: () => void;
}) {
  const appearance = useContext(AppearanceContext);
  const navigate = useBbNavigate();
  const rpc = useRpc<typeof rpcContract>();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const [showAll, setShowAll] = useState(false);
  const [expandedParents, setExpandedParents] = useState<Set<string>>(
    () => new Set(),
  );
  const threadIds = new Set(group.threads.map((thread) => thread.id));
  const rootThreads = group.threads.filter(
    (thread) => !thread.parentThreadId || !threadIds.has(thread.parentThreadId),
  );
  const visibleThreads =
    limitThreads && !showAll ? rootThreads.slice(0, 5) : rootThreads;
  const hasMore = limitThreads && !showAll && rootThreads.length > 5;

  const openProjectSettings = () => {
    window.location.assign(
      `/projects/${encodeURIComponent(group.id)}/settings`,
    );
  };

  const syncMain = () => {
    setMenuOpen(false);
    toast.promise(rpc.call("mainAndSync", { projectId: group.id }), {
      loading: "Switching to main and pulling…",
      success: "Main is up to date",
      error: (error) =>
        error instanceof Error ? error.message : "Couldn’t sync main",
    });
  };

  const renameProject = () => {
    setMenuOpen(false);
    const name = window.prompt("Rename project", group.name)?.trim();
    if (name && name !== group.name) {
      void rpc.call("renameProject", { projectId: group.id, name });
    }
  };

  const removeProject = () => {
    setMenuOpen(false);
    if (
      window.confirm(
        `Remove "${group.name}" and all of its threads? This cannot be undone.`,
      )
    ) {
      void rpc.call("removeProject", { projectId: group.id });
    }
  };

  const toggleClass =
    "mx-2 flex w-[calc(100%-1rem)] items-center gap-1.5 rounded-md py-1.5 pl-2.5 pr-2.5 " +
    "text-xs font-medium text-muted-foreground/70 transition-[padding] " +
    "group-hover/project:bg-accent/50 group-hover/project:pr-[4.5rem] " +
    "group-hover/project:text-muted-foreground group-focus-within/project:bg-accent/50 " +
    "group-focus-within/project:pr-[4.5rem] group-focus-within/project:text-muted-foreground";
  const actionsClass =
    "pointer-events-none absolute right-2 top-0.5 flex items-center gap-0.5 opacity-0 " +
    "transition-opacity group-hover/project:pointer-events-auto group-hover/project:opacity-100 " +
    "group-focus-within/project:pointer-events-auto group-focus-within/project:opacity-100";
  const actionBtnClass =
    "grid size-7 place-items-center rounded-md text-muted-foreground hover:text-foreground";
  const menuClass =
    "absolute right-0 top-8 z-50 min-w-44 rounded-md border bg-popover p-1 " +
    "text-popover-foreground shadow-md";

  return (
    <section>
      <div className="group/project relative">
        <button
          aria-expanded={!collapsed}
          className={toggleClass}
          onClick={onToggle}
          type="button"
        >
          <ChevronIcon collapsed={collapsed} />
          <span
            className="shrink-0"
            style={{ color: appearance.projectColor || undefined }}
          >
            {group.name}
          </span>
          {group.branchName ? (
            <span
              className="flex min-w-0 items-center gap-1 opacity-75"
              style={{ color: appearance.branchColor || undefined }}
            >
              <span aria-hidden="true">-</span>
              <BranchIcon />
              <span className="truncate">{group.branchName}</span>
            </span>
          ) : null}
        </button>

        <div className={actionsClass}>
          <div ref={menuRef}>
            <button
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label={`${group.name} actions`}
              className={actionBtnClass}
              onClick={() => setMenuOpen((open) => !open)}
              title="Project actions"
              type="button"
            >
              <MoreIcon />
            </button>

            {menuOpen ? (
              <div className={menuClass} role="menu">
                <MenuButton onClick={openProjectSettings}>
                  Project settings
                </MenuButton>
                <MenuButton onClick={syncMain}>Main &amp; Sync</MenuButton>
                <div className="my-1 h-px bg-border" />
                <MenuButton onClick={renameProject}>Rename</MenuButton>
                <MenuButton onClick={openProjectSettings}>
                  Add local path…
                </MenuButton>
                <MenuButton destructive onClick={removeProject}>
                  Remove
                </MenuButton>
              </div>
            ) : null}
          </div>

          <button
            aria-label={`New thread in ${group.name}`}
            className={actionBtnClass}
            onClick={() => {
              navigate.toCompose({ projectId: group.id, focusPrompt: true });
              onNavigate();
            }}
            title="New thread"
            type="button"
          >
            <NewThreadIcon />
          </button>
        </div>
      </div>

      {!collapsed ? (
        <div className="space-y-0.5">
          {visibleThreads.length === 0 ? (
            <div className="ml-5 mr-2 px-2.5 py-1.5 text-xs text-muted-foreground/60">
              No threads
            </div>
          ) : null}
          {visibleThreads.map((thread) => (
            <div className="space-y-px" key={thread.id}>
              <ThreadBlock
                activeThreadId={activeThreadId}
                children={group.threads.filter(
                  (candidate) => candidate.parentThreadId === thread.id,
                )}
                expanded={!limitThreads || expandedParents.has(thread.id)}
                limitChildren={limitThreads}
                nested
                onNavigate={onNavigate}
                onToggleChildren={() =>
                  setExpandedParents((current) =>
                    toggleSetItem(current, thread.id),
                  )
                }
                projectName={group.name}
                thread={thread}
              />
            </div>
          ))}
          {hasMore ? (
            <button
              className={
                "ml-5 mr-2 w-[calc(100%-1.75rem)] rounded-md px-2.5 py-1.5 text-left text-xs " +
                "font-medium text-muted-foreground opacity-55 transition-opacity " +
                "hover:bg-accent/50 hover:text-foreground hover:opacity-100 focus-visible:opacity-100"
              }
              onClick={() => setShowAll(true)}
              type="button"
            >
              Show more
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
