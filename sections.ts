// Sections other plugins add to the sidebar, above Pinned.
//
// A plugin offers sections by registering a discoverable RPC contract with
// SECTION_METHOD (see README). The sidebar finds every such plugin, asks each
// for its sections and draws them: plain links (the Sages plugin's sages) and
// threads it claims, which leave Pinned and Projects and keep their children.
// Rows carry the provider's badges. Everything is data, so a provider never
// runs code inside this plugin.
import { z } from "zod";

export const SECTION_METHOD = "sidebar-section.v1.get";
export const SECTION_REORDER_METHOD = "sidebar-section.v1.reorder";
export const SECTION_SET_HIDDEN_METHOD = "sidebar-section.v1.setHidden";

export const badgeSchema = z.object({
  label: z.string().min(1).max(40),
  tone: z
    .enum(["neutral", "info", "success", "warning", "danger"])
    .catch("neutral")
    .default("neutral"),
  /** "title" sits beside the row's title; "meta" on the line below it. */
  placement: z.enum(["title", "meta"]).catch("meta").default("meta"),
  href: z.url({ protocol: /^https$/ }).nullish().catch(null),
  title: z.string().max(500).nullish(),
});
export type Badge = z.infer<typeof badgeSchema>;

const badgesSchema = z.array(badgeSchema).max(8).catch([]).default([]);
const linkBase = {
  id: z.string().min(1),
  label: z.string().min(1).max(200),
  /** An in-app path, such as /plugins/sages/sages/<id>. */
  path: z.string().startsWith("/"),
  icon: z.string().nullish(),
  badges: badgesSchema,
  /**
   * A dot after the label: "working" while the linked chat runs a turn,
   * "unread" when it finished one the user has not seen, "error" when that
   * turn failed. Unknown values draw nothing.
   */
  status: z.enum(["working", "unread", "error"]).nullish().catch(null),
};
const linkSchema = z.object({
  ...linkBase,
  hidden: z.boolean().catch(false).default(false),
  children: z.array(z.object(linkBase)).max(200).default([]),
});
export type SectionLink = z.infer<typeof linkSchema>;

const actionBase = {
  label: z.string().min(1).max(60),
  icon: z.string().nullish(),
};
const sectionActionSchema = z.union([
  z.object({
    ...actionBase,
    /** An in-app path, such as /plugins/sages/sages. */
    path: z.string().startsWith("/"),
  }),
  z.object({
    ...actionBase,
    /** A window CustomEvent, namespaced as "<plugin-id>:<action-name>". */
    event: z.string().regex(/^[a-z0-9][a-z0-9-]*:[a-z0-9][a-z0-9-]*$/),
  }),
]);
export type SectionAction = z.infer<typeof sectionActionSchema>;
const sectionActionsSchema = z
  .array(z.unknown())
  .catch([])
  .default([])
  .transform((items) =>
    items.flatMap((item) => {
      const parsed = sectionActionSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  );

const detailLinkSchema = z.object({
  label: z.string().min(1).max(40),
  href: z.url({ protocol: /^https$/ }),
  title: z.string().max(500).nullish().catch(null),
});
export type DetailLink = z.infer<typeof detailLinkSchema>;
/**
 * Plain links drawn beside the project on a grouped thread's row, such as a
 * lane's PRs ("#123"). Malformed entries are dropped one by one.
 */
const detailLinksSchema = z
  .array(z.unknown())
  .catch([])
  .default([])
  .transform((items) =>
    items
      .flatMap((item) => {
        const parsed = detailLinkSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
      })
      .slice(0, 8),
  );

const sectionThreadSchema = z.object({
  threadId: z.string(),
  badges: badgesSchema,
  detailLinks: detailLinksSchema,
  activityAt: z.number().nullish().catch(null),
});
/**
 * A row heading threads it groups, such as an Envoy over its lanes. It links
 * to its own page; each grouped thread keeps its child threads under it.
 */
const groupSchema = z.object({
  ...linkBase,
  /** What the group is, shown beside its label ("Envoy"). */
  kind: z.string().max(20).nullish(),
  /** What each grouped thread is, shown on its row ("Lane"). */
  threadKind: z.string().max(20).nullish(),
  activityAt: z.number().nullish().catch(null),
  threads: z.array(sectionThreadSchema).max(200).default([]),
});
export type SectionGroup = z.infer<typeof groupSchema>;

export const sectionSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(60),
  /** Lower draws first; ties sort by plugin id. */
  order: z.number().default(0),
  links: z.array(linkSchema).max(500).default([]),
  /**
   * Threads drawn here with their child threads, latest activity first.
   * `activityAt` (epoch ms) is activity the provider knows of that the
   * thread's own timestamps may not show yet, such as a turn starting.
   */
  threads: z.array(sectionThreadSchema).max(1000).default([]),
  /** Group rows, drawn after the links, each over the threads it claims. */
  groups: z.array(groupSchema).max(200).default([]),
  /** Links can be dragged; the order goes to SECTION_REORDER_METHOD. */
  reorderable: z.boolean().default(false),
  /** Links can be hidden from the list; hidden ids go to SECTION_SET_HIDDEN_METHOD. */
  hideable: z.boolean().catch(false).default(false),
  /** Icon buttons/links drawn on the right side of the section header (e.g. New sage, New Envoy). */
  actions: sectionActionsSchema,
});
export const sectionsOutputSchema = z.object({
  sections: z.array(z.unknown()).max(20),
});
export type Section = z.infer<typeof sectionSchema> & { pluginId: string };

/**
 * Parses one provider's pages. A malformed section is dropped alone, so one
 * bad provider row never blanks the others; pages of the same section (one
 * per thousand thread ids) are joined.
 */
export function mergeSections(
  pluginId: string,
  pages: readonly z.infer<typeof sectionsOutputSchema>[],
): Section[] {
  const byId = new Map<string, Section>();
  for (const page of pages)
    for (const raw of page.sections) {
      const parsed = sectionSchema.safeParse(raw);
      if (!parsed.success) continue;
      const actions = parsed.data.actions
        .filter(
          (action) =>
            !("event" in action) || action.event.startsWith(`${pluginId}:`),
        )
        .slice(0, 4);
      const current = byId.get(parsed.data.id);
      if (!current) {
        byId.set(parsed.data.id, { ...parsed.data, pluginId, actions });
        continue;
      }
      if (!current.links.length) current.links = parsed.data.links;
      if (!current.actions.length) current.actions = actions;
      current.threads.push(...parsed.data.threads);
      // A later page adds its threads to groups already seen.
      for (const group of parsed.data.groups) {
        const seen = current.groups.find((each) => each.id === group.id);
        if (seen) seen.threads.push(...group.threads);
        else current.groups.push(group);
      }
    }
  return [...byId.values()];
}

export function sortSections(sections: Section[]): Section[] {
  return sections.sort(
    (a, b) =>
      a.order - b.order ||
      a.pluginId.localeCompare(b.pluginId) ||
      a.id.localeCompare(b.id),
  );
}
