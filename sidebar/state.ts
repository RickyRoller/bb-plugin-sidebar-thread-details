import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRealtime, useRpc, useSdk } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "../server";
import {
  appearanceSchema,
  defaultAppearance,
  type Appearance,
} from "../appearance";
import {
  SECTION_METHOD,
  mergeSections,
  sectionsOutputSchema,
  sortSections,
  type Badge,
  type DetailLink,
  type Section,
} from "../sections";

export const AppearanceContext = createContext<Appearance>(defaultAppearance);

export type Claim = {
  badges: readonly Badge[];
  detailLinks: readonly DetailLink[];
  group?: string;
};
export const SectionThreadContext = createContext(new Map<string, Claim>());

const COLLAPSED_PROJECTS_KEY = "sidebar-thread-details:collapsed-projects";

export function loadCollapsedProjects(): Set<string> {
  try {
    const stored = JSON.parse(
      localStorage.getItem(COLLAPSED_PROJECTS_KEY) ?? "[]",
    );
    return new Set(Array.isArray(stored) ? stored : []);
  } catch {
    return new Set();
  }
}

export function saveCollapsedProjects(ids: Set<string>) {
  try {
    localStorage.setItem(COLLAPSED_PROJECTS_KEY, JSON.stringify([...ids]));
  } catch {
    // Storage can be unavailable (private mode, quota); collapse still works for the session.
  }
}

const groupOrderKey = (section: Section) =>
  `sidebar-thread-details:group-order:${section.pluginId}:${section.id}`;

export function loadGroupOrder(section: Section): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(groupOrderKey(section)) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function saveGroupOrder(section: Section, ids: string[]) {
  try {
    localStorage.setItem(groupOrderKey(section), JSON.stringify(ids));
  } catch {
    // Storage can be unavailable; the order still holds for the session.
  }
}

export function toggleSetItem(current: Set<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/**
 * Every section other plugins offer (see sections.ts), kept per provider. A
 * provider's refresh refetches only its own sections; bursts of refreshes
 * collapse into one request. A refresh from an unknown provider, or with no
 * provider named, finds providers again, so a plugin installed, reloaded or
 * removed later is picked up. A provider whose request fails keeps the
 * sections it last returned.
 */
export function useSidebarSections(threadIds: string[]) {
  const sdk = useSdk();
  const [byPlugin, setByPlugin] = useState(new Map<string, Section[]>());
  const known = useRef(new Set<string>());
  const idsKey = [...threadIds].sort().join("\u0000");
  const generations = useRef(new Map<string, number>());

  const load = useCallback(
    (pluginId: string) => {
      const generation = (generations.current.get(pluginId) ?? 0) + 1;
      generations.current.set(pluginId, generation);
      const ids = idsKey ? idsKey.split("\u0000") : [];
      // One lookup per thousand rows, never a request per thread.
      const pageCount = Math.max(1, Math.ceil(ids.length / 1000));
      const requests = Array.from({ length: pageCount }, (_, pageIndex) =>
        sdk.plugins.callRpc({
          pluginId,
          method: SECTION_METHOD,
          input: {
            threadIds: ids.slice(pageIndex * 1000, (pageIndex + 1) * 1000),
          },
          outputSchema: sectionsOutputSchema,
        }),
      );
      void Promise.all(requests).then(
        (pages) => {
          if (generations.current.get(pluginId) !== generation) return;
          if (!known.current.has(pluginId)) return;
          setByPlugin((current) =>
            new Map(current).set(pluginId, mergeSections(pluginId, pages)),
          );
        },
        () => {
          // Keep the last sections returned by this provider on transient failure.
        },
      );
    },
    [sdk, idsKey],
  );

  const discovery = useRef(0);
  const loadAll = useCallback(() => {
    const generation = ++discovery.current;
    void sdk.plugins
      .experimental_discoverRpc({ method: SECTION_METHOD })
      .then((methods) => [...new Set(methods.map((each) => each.pluginId))])
      .catch(() => [...known.current])
      .then((pluginIds) => {
        if (generation !== discovery.current) return;
        known.current = new Set(pluginIds);
        setByPlugin(
          (current) =>
            new Map([...current].filter(([id]) => known.current.has(id))),
        );
        pluginIds.forEach(load);
      });
  }, [sdk, load]);
  useEffect(loadAll, [loadAll]);

  const timers = useRef(new Map<string, number>());
  useEffect(
    () => () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer);
    },
    [],
  );

  useRealtime("sections-refresh", (payload) => {
    const named =
      payload !== null && typeof payload === "object" && "pluginId" in payload
        ? payload.pluginId
        : undefined;
    const key =
      typeof named === "string" && known.current.has(named) ? named : "";
    if (timers.current.has(key)) return;
    timers.current.set(
      key,
      window.setTimeout(() => {
        timers.current.delete(key);
        if (key) load(key);
        else loadAll();
      }, 150),
    );
  });

  return useMemo(() => sortSections([...byPlugin.values()].flat()), [byPlugin]);
}

export function useAppearance() {
  const rpc = useRpc<typeof rpcContract>();
  const [appearance, setAppearance] = useState(defaultAppearance);
  const receiveAppearance = useCallback((payload: unknown) => {
    const parsed = appearanceSchema.safeParse(payload);
    if (parsed.success) setAppearance(parsed.data);
  }, []);

  useRealtime("appearance", receiveAppearance);
  useEffect(() => {
    let current = true;
    void rpc.call("getAppearance", {}).then(
      (value) => {
        if (current) setAppearance(value);
      },
      () => {
        // Keep theme defaults if the backend is temporarily unavailable.
      },
    );
    return () => {
      current = false;
    };
  }, [rpc]);

  return appearance;
}

/** The app's current path, kept current across in-app navigation. */
export function usePathname(): string {
  const [pathname, setPathname] = useState(window.location.pathname);
  useEffect(() => {
    const navigation =
      "navigation" in window && window.navigation instanceof EventTarget
        ? window.navigation
        : undefined;
    const update = () =>
      setTimeout(() => setPathname(window.location.pathname), 0);
    navigation?.addEventListener("navigate", update);
    window.addEventListener("popstate", update);
    return () => {
      navigation?.removeEventListener("navigate", update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return pathname;
}
