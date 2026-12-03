import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { AppearanceSettings } from "./sidebar/appearance-settings";
import { SidebarThreadList } from "./sidebar/thread-list";

export default definePluginApp((app) => {
  app.slots.settingsSection({
    id: "appearance",
    title: "Sidebar appearance",
    description:
      "Tune label colors and thread indentation. Empty colors use the BB theme.",
    component: AppearanceSettings,
  });
  app.slots.experimental_threadList({
    id: "thread-details",
    title: "Thread details",
    description: "Project and branch context with quick pin controls.",
    component: SidebarThreadList,
  });
});
