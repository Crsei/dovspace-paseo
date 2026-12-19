import type { TFunction } from "i18next";
import { router } from "expo-router";
import {
  Blocks,
  CircleCheck,
  FileText,
  FolderGit2,
  FolderKanban,
  Layers,
  ListPlus,
  LogIn,
  MessagesSquare,
  Settings,
  SquarePen,
} from "lucide-react-native";
import { useContext, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { resolveAgentLabel } from "@/agent-presentation";
import { getIsElectron, isWeb } from "@/constants/platform";
import { openPmPage } from "@/features/pm-container/navigate";
import { WorkbenchNavigationContext } from "@/features/pm-container/page-store";
import type { AggregatedAgent } from "@/hooks/use-aggregated-agents";
import { useHardwareKeyboardPresent } from "@/keyboard";
import { buildPluginPageRoute } from "@/plugins/gallery/routes";
import { useInstalledPlugins } from "@/plugins/registry";
import { buildPluginSurfaceRoute } from "@/plugins/routes";
import { useHosts } from "@/runtime/host-runtime";
import type { InstalledPlugin } from "@/plugins/types";
import type { HostProfile } from "@/types/host-connection";
import { generateDraftId } from "@/stores/draft-keys";
import {
  navigateToWorkspace,
  useLastWorkspaceSelection,
} from "@/stores/navigation-active-workspace-store";
import { clearCommandCenterFocusRestoreElement } from "@/utils/command-center-focus-restore";
import {
  buildNewWorkspaceRoute,
  buildProjectSettingsRoute,
  buildSettingsHostSectionRoute,
  buildSettingsSectionRoute,
  isPmSettingsSection,
  SETTINGS_SECTION_SLUGS,
} from "@/utils/host-routes";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import type { ProjectSummary } from "@/utils/projects";
import type { CommandCenterContribution, CommandCenterIcon } from "./contributions";
import { getCommandCenterIcon } from "./icon";
import { joinSubtitleParts } from "./results";
import type { CommandCenterTab } from "./tabs";
import { usePmSearch, type PmSearchDirectory } from "./use-pm-search";
import type { PmSearchEntry } from "./pm-search";

const groups = {
  actions: [0, ListPlus],
  project: [1, FolderKanban],
  work_item: [2, CircleCheck],
  document: [3, FileText],
  conversations: [4, MessagesSquare],
  repositories: [5, FolderGit2],
  settings: [6, Settings],
  plugins: [7, Blocks],
  memberships: [8, Layers],
} as const;

function result(
  group: keyof typeof groups,
  sectionTitle: string,
  id: string,
  title: string,
  subtitle: string | undefined,
  keywords: readonly string[],
  open: () => void,
  icon?: CommandCenterIcon,
): CommandCenterContribution {
  const [groupRank, symbol] = groups[group];
  return {
    id: `global:${group}:${id}`,
    group: group === "actions" ? group : `global:${group}`,
    groupRank,
    rank: 0,
    visibility: group === "actions" || group === "memberships" ? "always" : "query",
    keywords,
    presentation: {
      kind: "action",
      title,
      subtitle,
      sectionTitle,
      icon: icon ?? getCommandCenterIcon(symbol),
    },
    run: () => {
      clearCommandCenterFocusRestoreElement();
      open();
    },
  };
}

function agentResults(
  t: TFunction,
  active: readonly AggregatedAgent[],
  history: readonly AggregatedAgent[] | undefined,
) {
  const section = t("shell.commandCenter.global.conversations");
  const results: CommandCenterContribution[] = [];
  const seen = new Set<string>();
  const add = (agent: AggregatedAgent) => {
    const { serverId, id: agentId, workspaceId, projectPlacement } = agent;
    const key = `${serverId}:${agentId}`;
    if (seen.has(key)) return;
    seen.add(key);
    const subtitle = joinSubtitleParts([
      agent.archivedAt ? t("agentList.badges.archived") : null,
      projectPlacement?.workspaceName,
      projectPlacement?.projectName,
      projectPlacement?.checkout?.isGit ? projectPlacement.checkout.currentBranch : null,
      agent.serverLabel,
      agent.provider,
    ]);
    results.push(
      result(
        "conversations",
        section,
        key,
        resolveAgentLabel(agent.title) ?? t("agentList.fallbackTitle"),
        subtitle,
        [agentId, "agent", "chat", "conversation", "history", "会话", "对话", "历史"],
        () => navigateToAgent({ serverId, agentId, workspaceId, pin: true }),
      ),
    );
  };
  // The live directory wins if a turn renamed a conversation during the history request.
  for (const agent of active) add(agent);
  if (history) for (const agent of history) add(agent);
  return results;
}

const entityKeywords = {
  work_item: "task issue 任务",
  document: "document 文档",
  project: "project 项目",
};

function pmResults(
  t: TFunction,
  directory: PmSearchDirectory | undefined,
  entries: readonly PmSearchEntry[] | undefined,
  signedOut: boolean,
  workbenchHost: string | null,
  searching: boolean,
) {
  const results: CommandCenterContribution[] = [];
  const section = t("shell.commandCenter.actions");
  if (signedOut && searching) {
    results.push(
      result(
        "actions",
        section,
        "pm-login",
        t("shell.commandCenter.global.signIn"),
        undefined,
        ["pm", "project", "document", "task", "项目", "任务", "文档"],
        () => openPmPage("/pm/"),
        getCommandCenterIcon(LogIn),
      ),
    );
  }
  if (!directory) return results;
  const { actorId, selected, workspaces, createTaskPath } = directory;
  if (searching || !selected) {
    for (const workspace of workspaces) {
      results.push(
        result(
          "memberships",
          t("shell.commandCenter.global.pmWorkspaces"),
          `${actorId}:${workspace.id}`,
          workspace.name,
          undefined,
          ["workspace", "pm", "工作区"],
          () => openPmPage(`/pm/${workspace.id}/home`),
        ),
      );
    }
  }
  if (!selected) return results;
  const scope = `${actorId}:${selected.id}:${selected.version}`;
  if (createTaskPath) {
    results.push(
      result(
        "actions",
        section,
        `task:${scope}`,
        t("shell.commandCenter.global.createTask"),
        selected.name,
        ["new task", "create issue", "create task", "新建任务", "创建任务", "pm"],
        () => openPmPage(createTaskPath),
      ),
    );
  }
  if (!entries) return results;
  const titles = {
    project: t("shell.commandCenter.global.projects"),
    work_item: t("shell.commandCenter.global.tasks"),
    document: t("shell.commandCenter.global.documents"),
  };
  const projects = new Map<string, string>();
  for (const item of entries) if (item.kind === "project") projects.set(item.id, item.title);
  for (const { id, kind, path, title, projectId } of entries) {
    const project = kind !== "project" && projectId ? (projects.get(projectId) ?? projectId) : null;
    const subtitle = joinSubtitleParts([id, project, selected.name]);
    results.push(
      result(
        kind,
        titles[kind],
        `${scope}:${id}`,
        title,
        subtitle,
        [titles[kind], entityKeywords[kind], projectId ?? ""],
        () => openPmPage(path),
      ),
    );
    if (kind === "project" && workbenchHost) {
      const repositories = t("shell.commandCenter.global.repositories");
      results.push(
        result(
          "repositories",
          repositories,
          `pm:${scope}:${id}`,
          `${title} · ${repositories}`,
          subtitle,
          ["repo", "git", "仓库"],
          () =>
            router.push(
              buildPluginSurfaceRoute(
                workbenchHost,
                "dovspace-workbench",
                { kind: "surface", id: "project" },
                {
                  workspaceId: selected.id,
                  projectId: id,
                  section: "repositories",
                },
              ),
            ),
        ),
      );
    }
  }
  return results;
}

function visibleSetting(id: (typeof SETTINGS_SECTION_SLUGS)[number], keyboard: boolean) {
  if ((isPmSettingsSection(id) || id === "editor") && !isWeb) return false;
  if (id === "shortcuts" && !keyboard) return false;
  return (
    !["browser", "integrations", "permissions", "notifications"].includes(id) || getIsElectron()
  );
}

function rememberedProject(
  projects: readonly ProjectSummary[],
  remembered: { serverId: string; workspaceId: string },
) {
  return projects.find((project) =>
    project.hosts.some(
      (item) =>
        item.serverId === remembered.serverId &&
        item.isOnline &&
        item.workspaces.some(
          (ws) => ws.id === remembered.workspaceId && !ws.archivingAt && !ws.background,
        ),
    ),
  );
}

function hostResults(
  t: TFunction,
  hosts: readonly HostProfile[],
  plugins: readonly InstalledPlugin[],
  projects: readonly ProjectSummary[],
  keyboard: boolean,
) {
  const results: CommandCenterContribution[] = [];
  const settings = t("sidebar.actions.settings");
  const pluginLabel = t("settings.hostSections.plugins");
  const repositories = t("shell.commandCenter.global.repositories");
  for (const id of SETTINGS_SECTION_SLUGS) {
    if (!visibleSetting(id, keyboard)) continue;
    const pm = isPmSettingsSection(id);
    const title = pm ? t(`settings.pm.${id}`) : t(`settings.sections.${id}`);
    results.push(
      result(
        "settings",
        settings,
        id,
        title,
        pm ? t("shell.commandCenter.projectManagement") : undefined,
        [settings, "settings", id, id === "appearance" ? "theme font dark light 主题 字体" : ""],
        () => router.push(buildSettingsSectionRoute(id)),
      ),
    );
  }
  for (const { serverId, label } of hosts) {
    results.push(
      result(
        "settings",
        settings,
        `plugins:${serverId}`,
        pluginLabel,
        label,
        ["plugins", "extensions", "插件", settings],
        () => router.push(buildSettingsHostSectionRoute(serverId, "plugins")),
      ),
    );
  }
  for (const { serverId, id } of plugins) {
    const label = hosts.find((host) => host.serverId === serverId)?.label;
    results.push(
      result(
        "plugins",
        pluginLabel,
        `${serverId}:${id}`,
        id,
        label,
        [pluginLabel, "plugin", "插件"],
        () => router.push(buildPluginPageRoute(serverId, id)),
      ),
    );
  }
  for (const project of projects) {
    for (const host of project.hosts) {
      const { serverId, projectId, repoRoot, workspaces } = host;
      if (
        !workspaces.some((workspace) => workspace.workspaceKind !== "directory") &&
        !project.githubUrl
      )
        continue;
      const local = workspaces.find(
        (workspace) => workspace.workspaceKind === "local_checkout" && !workspace.archivingAt,
      );
      results.push(
        result(
          "repositories",
          repositories,
          `host:${serverId}:${projectId}`,
          project.projectName,
          joinSubtitleParts([
            host.isOnline ? null : t("common.connectionStatus.offline"),
            host.serverName,
            repoRoot,
          ]),
          [repositories, "repo", "repository", "git", "仓库", project.githubUrl ?? ""],
          () => {
            if (local) navigateToWorkspace({ serverId, workspaceId: local.id });
            else router.push(buildProjectSettingsRoute(serverId, projectId));
          },
        ),
      );
    }
  }
  return results;
}

export function useGlobalSearch(input: {
  open: boolean;
  tab: CommandCenterTab;
  hasQuery: boolean;
  registered: readonly CommandCenterContribution[];
  projects: readonly ProjectSummary[];
  agents: readonly AggregatedAgent[];
  history?: readonly AggregatedAgent[];
}) {
  const { t } = useTranslation();
  const { open, tab, hasQuery, registered, projects, agents, history } = input;
  const enabled = open && (tab === "all" || tab === "actions");
  const searching = enabled && tab === "all" && hasQuery;
  const workbenchHost = useContext(WorkbenchNavigationContext);
  const pm = usePmSearch(enabled, searching);
  const hosts = useHosts();
  const plugins = useInstalledPlugins();
  const keyboard = useHardwareKeyboardPresent();
  const remembered = useLastWorkspaceSelection();
  const conversations = useMemo(
    () => (searching ? agentResults(t, agents, history) : []),
    [searching, t, agents, history],
  );
  const local = useMemo(
    () => (searching ? hostResults(t, hosts, plugins, projects, keyboard) : []),
    [searching, t, hosts, plugins, projects, keyboard],
  );
  const { directory, entries, signedOut } = pm;
  const remote = useMemo(
    () => pmResults(t, directory, entries, signedOut, workbenchHost, searching),
    [t, directory, entries, signedOut, workbenchHost, searching],
  );
  const contributions = useMemo(() => {
    if (!enabled) return registered;
    const actions: CommandCenterContribution[] = [];
    if (!registered.some((item) => item.id === "workspace:tab:new-agent")) {
      const last = remembered && rememberedProject(projects, remembered);
      actions.push(
        result(
          "actions",
          t("shell.commandCenter.actions"),
          "new-agent",
          t("shell.commandCenter.newAgent"),
          last?.projectName,
          ["new agent", "start agent", "chat", "启动 Agent", "新建 Agent", "对话"],
          () => {
            if (last && remembered)
              navigateToWorkspace({
                ...remembered,
                target: { kind: "draft", draftId: generateDraftId() },
              });
            else router.push(buildNewWorkspaceRoute({ serverId: workbenchHost ?? undefined }));
          },
          getCommandCenterIcon(SquarePen),
        ),
      );
    }
    return [...actions, ...remote, ...registered, ...conversations, ...local];
  }, [enabled, registered, remembered, projects, t, workbenchHost, remote, conversations, local]);
  return {
    contributions,
    loading: pm.loading,
    error: pm.error,
    chooseWorkspace: !!directory && !directory.selected && directory.workspaces.length > 1,
  };
}
