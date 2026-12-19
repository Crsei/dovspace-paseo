import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useId, useMemo, useReducer, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  openExternalUrl,
  useRpc,
  useSettings,
  useTranslation,
  type PluginClientContext,
  type PluginScreenProps,
} from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import {
  pmConnection,
  pmPagesRpc,
  pmProjectsRpc,
  pmSessionRpc,
  pmStatusRpc,
  pmWorkspacesRpc,
  type PmConnectionValues,
  type PmPageLink,
  type PmProject,
  type PmSession,
  type PmStatus,
  type PmWorkspace,
} from "../shared/contracts.js";
import {
  browserProjects,
  browserSession,
  browserWorkspace,
  browserWorkspaces,
} from "./browser-session.js";
import { healthLabel, failedChecks } from "./health.js";
import { messages } from "./messages.js";
import { pmBrowser, type PmBrowser } from "./web.js";

interface PmOverviewProps extends PluginScreenProps {
  client: PluginClientContext;
}

interface OverviewStyles {
  screen: object;
  content: object;
  header: object;
  title: object;
  card: object;
  sectionTitle: object;
  label: object;
  text: object;
  muted: object;
  mono: object;
  error: object;
  warning: object;
  success: object;
  row: object;
  stack: object;
  button: object;
  buttonDisabled: object;
  buttonText: object;
  secondaryButton: object;
  secondaryText: object;
  listRow: object;
  listRowSelected: object;
  pageRow: object;
  pageRowDisabled: object;
  pageGroup: object;
  spacer: object;
}

const PAGE_GROUPS: readonly PmPageLink["group"][] = [
  "entry",
  "workspace",
  "project",
  "agent",
  "account",
  "system",
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function useOverviewStyles(theme: PluginScreenProps["theme"], compact: boolean): OverviewStyles {
  return useMemo(
    () => ({
      screen: { flex: 1, backgroundColor: theme.colors.surface0 },
      content: {
        padding: compact ? 16 : 24,
        gap: 16,
        paddingBottom: 32,
      },
      header: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 8,
        flexWrap: "wrap" as const,
      },
      title: {
        color: theme.colors.foreground,
        fontSize: compact ? 20 : 24,
        fontWeight: "600" as const,
      },
      card: {
        padding: 14,
        gap: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      },
      sectionTitle: {
        color: theme.colors.foreground,
        fontSize: 15,
        fontWeight: "600" as const,
      },
      label: {
        color: theme.colors.foregroundMuted,
        fontSize: 12,
        letterSpacing: 0.5,
        textTransform: "uppercase" as const,
      },
      text: { color: theme.colors.foreground },
      muted: { color: theme.colors.foregroundMuted },
      mono: { color: theme.colors.foregroundMuted, fontFamily: "monospace" as const },
      error: { color: theme.colors.statusDanger },
      warning: { color: theme.colors.statusWarning },
      success: { color: theme.colors.statusSuccess },
      row: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 8,
        flexWrap: "wrap" as const,
      },
      stack: { gap: 6 },
      button: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 9,
        backgroundColor: theme.colors.accent,
        alignSelf: "flex-start" as const,
      },
      buttonDisabled: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 9,
        backgroundColor: theme.colors.accent,
        alignSelf: "flex-start" as const,
        opacity: 0.45,
      },
      buttonText: {
        color: theme.colors.accentForeground,
        fontWeight: "600" as const,
      },
      secondaryButton: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
        alignSelf: "flex-start" as const,
      },
      secondaryText: { color: theme.colors.foreground },
      listRow: {
        padding: 10,
        gap: 3,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      listRowSelected: {
        padding: 10,
        gap: 3,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.accent,
        backgroundColor: theme.colors.surface2,
      },
      pageRow: {
        paddingVertical: 8,
        paddingHorizontal: 10,
        gap: 2,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      pageRowDisabled: {
        paddingVertical: 8,
        paddingHorizontal: 10,
        gap: 2,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
        opacity: 0.45,
      },
      pageGroup: { gap: 6, paddingTop: 4 },
      spacer: { flex: 1 },
    }),
    [theme, compact],
  );
}

// Private reads belong to one screen and one auth generation. A late response from
// a previous login must never populate a new session, even for the same workspace.
const overviewQuery = { retry: false, staleTime: Infinity, gcTime: 0 } as const;

interface Selection {
  generation: number;
  signedOut: boolean;
  workspaceId: string | null;
  projectId: string | null;
}

type SelectionAction =
  | { type: "changed" | "signed-out" }
  | { type: "expired"; generation: number }
  | { type: "workspace"; id: string | null }
  | { type: "project"; id: string };

function updateSelection(current: Selection, action: SelectionAction): Selection {
  if (action.type === "expired" && current.generation !== action.generation) return current;
  switch (action.type) {
    case "workspace":
      if (current.workspaceId === action.id) return current;
      return { ...current, workspaceId: action.id, projectId: null };
    case "project":
      return { ...current, projectId: current.projectId === action.id ? null : action.id };
    case "changed":
    case "signed-out":
    case "expired":
      return {
        generation: current.generation + 1,
        signedOut: action.type !== "changed",
        workspaceId: null,
        projectId: null,
      };
  }
}

function useOverviewConnection(configuredBaseUrl: string | null, scope: readonly unknown[]) {
  const statusRpc = useRpc(pmStatusRpc);
  const pagesRpc = useRpc(pmPagesRpc);
  const status = useQuery({
    ...overviewQuery,
    queryKey: [...scope, "status"],
    enabled: !!configuredBaseUrl,
    queryFn: () => statusRpc({ probe: true }),
  });
  // The environment can override the setting. Use the effective origin from
  // either public RPC, without waiting for slow health probes or guessing.
  const registry = useQuery({
    ...overviewQuery,
    queryKey: [...scope, "pages"],
    enabled: !!configuredBaseUrl,
    queryFn: () => pagesRpc({}),
  });
  const baseUrl = registry.data?.baseUrl ?? status.data?.baseUrl ?? null;
  const browser = useMemo(() => pmBrowser(baseUrl), [baseUrl]);
  return {
    baseUrl,
    browser,
    registry,
    status: status.data ?? null,
    statusLoading: status.isFetching,
    statusError: status.error?.message ?? null,
    originError: !baseUrl && registry.error ? (status.error?.message ?? null) : null,
  };
}

function useDirectory(
  connection: { baseUrl: string | null; browser: PmBrowser | null; originError: string | null },
  privateScope: readonly unknown[],
  selection: Selection,
  dispatch: (action: SelectionAction) => void,
) {
  const sessionRpc = useRpc(pmSessionRpc);
  const workspacesRpc = useRpc(pmWorkspacesRpc);
  const { baseUrl, browser } = connection;
  useEffect(() => browser?.subscribeSession((type) => dispatch({ type })), [browser, dispatch]);

  const signedOut = () => dispatch({ type: "expired", generation: selection.generation });
  const sessionQuery = useQuery({
    ...overviewQuery,
    queryKey: [...privateScope, "session"],
    enabled: !!baseUrl && !selection.signedOut,
    queryFn: ({ signal }) =>
      browser ? browserSession(browser.reader(signal, signedOut)) : sessionRpc({}),
  });
  const session = sessionQuery.data ?? null;
  const actorId = session?.actor?.id;
  const directory = useQuery({
    ...overviewQuery,
    queryKey: [...privateScope, "workspaces", actorId],
    enabled: !!actorId,
    queryFn: ({ signal }) =>
      browser ? browserWorkspaces(browser.reader(signal, signedOut)) : workspacesRpc({}),
  });
  const workspaces = directory.data?.items;
  const refetchWorkspaces = directory.refetch;
  useEffect(() => {
    if (!browser || !actorId) return;
    return browser.subscribeWorkspace(actorId, (id, changed) => {
      dispatch({ type: "workspace", id });
      // A newly created PM workspace may not be in this screen's directory yet.
      if (changed && id && workspaces && !workspaces.some((item) => item.id === id)) {
        void refetchWorkspaces();
      }
    });
  }, [browser, actorId, workspaces, refetchWorkspaces, dispatch]);

  const workspace = browser
    ? browserWorkspace(workspaces ?? [], selection.workspaceId)
    : workspaces?.find((item) => item.id === selection.workspaceId);
  const selectWorkspace = useCallback(
    (id: string) => {
      dispatch({ type: "workspace", id });
      if (browser && actorId) browser.rememberWorkspace(actorId, id);
    },
    [actorId, browser, dispatch],
  );
  return {
    workspace,
    selectWorkspace,
    signedOut,
    actorId,
    directoryUpdatedAt: directory.dataUpdatedAt,
    session,
    sessionError: sessionQuery.error?.message ?? connection.originError,
    workspaces: workspaces ?? null,
    workspacesLoading: directory.isFetching,
    workspacesError: directory.error?.message ?? null,
  };
}

function useOverviewData(configuredBaseUrl: string | null) {
  const projectsRpc = useRpc(pmProjectsRpc);
  const pagesRpc = useRpc(pmPagesRpc);
  const instance = useId();
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [selection, dispatch] = useReducer(updateSelection, {
    generation: 0,
    signedOut: false,
    workspaceId: null,
    projectId: null,
  });
  const refresh = useCallback(() => {
    setRefreshNonce((nonce) => nonce + 1);
    dispatch({ type: "changed" });
  }, []);
  const scope = ["pm-overview", instance, refreshNonce];
  const connection = useOverviewConnection(configuredBaseUrl, scope);
  const { baseUrl, browser, registry } = connection;
  const privateScope = [...scope, baseUrl, selection.generation];
  const directory = useDirectory(connection, privateScope, selection, dispatch);
  const { workspace, actorId, signedOut } = directory;
  const selectedWorkspaceId = workspace?.id ?? null;
  const projects = useQuery({
    ...overviewQuery,
    queryKey: [
      ...privateScope,
      "projects",
      actorId,
      selectedWorkspaceId,
      directory.directoryUpdatedAt,
    ],
    enabled: !!workspace,
    queryFn: ({ signal }) => {
      if (!workspace) throw new Error("Select a PM workspace.");
      if (browser) return browserProjects(browser.reader(signal, signedOut), workspace);
      return projectsRpc({ workspaceId: workspace.id });
    },
  });
  const selectedProjectId =
    selection.projectId && projects.data?.items.some((item) => item.id === selection.projectId)
      ? selection.projectId
      : null;
  const scopedPages = useQuery({
    ...overviewQuery,
    queryKey: [...privateScope, "pages", selectedWorkspaceId, selectedProjectId],
    enabled: !!selectedWorkspaceId,
    queryFn: () => pagesRpc({ workspaceId: selectedWorkspaceId, projectId: selectedProjectId }),
  });
  const pages = selectedWorkspaceId ? scopedPages : registry;
  const toggleProject = useCallback((id: string) => dispatch({ type: "project", id }), []);

  return {
    baseUrl,
    browser,
    status: connection.status,
    statusLoading: connection.statusLoading,
    statusError: connection.statusError,
    session: directory.session,
    signedOut: selection.signedOut,
    sessionError: directory.sessionError,
    workspaces: directory.workspaces,
    workspacesLoading: directory.workspacesLoading,
    workspacesError: directory.workspacesError,
    projects: projects.data?.items ?? null,
    projectsTruncated: projects.data?.truncated ?? false,
    projectsLoading: projects.isFetching,
    projectsError: projects.error?.message ?? null,
    pages: pages.data?.pages ?? null,
    pagesLoading: pages.isFetching,
    pagesError: pages.error?.message ?? null,
    selectedWorkspaceId,
    selectedProjectId,
    refresh,
    selectWorkspace: directory.selectWorkspace,
    toggleProject,
  };
}

interface StatusBadgeProps {
  status: PmStatus | null;
  loading: boolean;
  statusError: string | null;
  styles: OverviewStyles;
}

function StatusBadge({ status, loading, statusError, styles }: StatusBadgeProps) {
  const { t } = useTranslation(messages);
  const labelKey = healthLabel(status, loading, statusError);
  const color = {
    loading: styles.muted,
    ready: styles.success,
    degraded: styles.warning,
    unavailable: styles.error,
  }[labelKey];
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{t("status")}</Text>
      <Text style={color}>{t(labelKey)}</Text>
    </View>
  );
}

interface StatusMessagesProps {
  status: PmStatus | null;
  statusError: string | null;
  settingsError: string | null;
  openError: string | null;
  styles: OverviewStyles;
}

function StatusMessages({
  status,
  statusError,
  settingsError,
  openError,
  styles,
}: StatusMessagesProps) {
  const { t } = useTranslation(messages);
  const contractText = status
    ? `${t("contract")} ${status.contract.version} · ${t("commit")} ${status.contract.commit.slice(0, 8) || "—"}`
    : null;
  const probeText = status
    ? `live ${status.live.status ?? "—"} · ready ${status.ready.status ?? "—"} · Agent API ${status.agent.status ?? "—"}`
    : null;
  const failures = status ? failedChecks(status) : [];
  return (
    <>
      {probeText ? <Text style={styles.muted}>{probeText}</Text> : null}
      {failures.map((key) => (
        <Text key={key} style={styles.warning}>
          {t(key)}
        </Text>
      ))}
      {statusError ? <Text style={styles.error}>{statusError}</Text> : null}
      {contractText ? <Text style={styles.muted}>{contractText}</Text> : null}
      {settingsError ? (
        <Text style={styles.error}>{t("settingsLoadError", { error: settingsError })}</Text>
      ) : null}
      {openError ? <Text style={styles.error}>{openError}</Text> : null}
    </>
  );
}

interface StatusCardProps {
  status: PmStatus | null;
  loading: boolean;
  statusError: string | null;
  settingsError: string | null;
  openError: string | null;
  baseUrl: string | null;
  styles: OverviewStyles;
  onOpen(): void;
  onRefresh(): void;
}

function StatusCard({
  status,
  loading,
  statusError,
  settingsError,
  openError,
  baseUrl,
  styles,
  onOpen,
  onRefresh,
}: StatusCardProps) {
  const { t } = useTranslation(messages);
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t("connection")}</Text>
      <View style={styles.stack}>
        <Text style={styles.label}>{t("baseUrl")}</Text>
        <Text style={styles.mono}>{baseUrl ?? "—"}</Text>
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          disabled={!baseUrl}
          onPress={onOpen}
          style={baseUrl ? styles.button : styles.buttonDisabled}
        >
          <Text style={styles.buttonText}>{t("openPm")}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>{loading ? t("loading") : t("refresh")}</Text>
        </Pressable>
      </View>
      <StatusBadge
        status={status}
        loading={loading}
        statusError={statusError ?? settingsError}
        styles={styles}
      />
      <StatusMessages
        status={status}
        statusError={statusError}
        settingsError={settingsError}
        openError={openError}
        styles={styles}
      />
    </View>
  );
}

interface MappingCardProps {
  paseoWorkspaceId: string;
  mapping: { pmWorkspaceId: string; pmProjectId: string | null } | null;
  mappedHome: { loading: boolean; url: string | null; error: string | null };
  styles: OverviewStyles;
  onOpen(url: string): void;
  onOpenSettings(): void;
}

function MappingCard({
  paseoWorkspaceId,
  mapping,
  mappedHome,
  styles,
  onOpen,
  onOpenSettings,
}: MappingCardProps) {
  const { t } = useTranslation(messages);
  const openHome = useCallback(() => {
    if (mappedHome.url) onOpen(mappedHome.url);
  }, [mappedHome.url, onOpen]);
  let content;
  if (!mapping) {
    content = (
      <View style={styles.stack}>
        <Text style={styles.warning}>{t("unmapped")}</Text>
        <Text style={styles.muted}>{t("addMappingHint")}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={onOpenSettings}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>{t("settings")}</Text>
        </Pressable>
      </View>
    );
  } else if (mappedHome.loading) content = <Text style={styles.muted}>{t("loading")}</Text>;
  else if (mappedHome.error) {
    content = (
      <View style={styles.stack}>
        <Text style={styles.error}>{t("mappingHomeError")}</Text>
        <Text style={styles.muted}>{mappedHome.error}</Text>
      </View>
    );
  } else if (mappedHome.url) {
    content = (
      <Pressable accessibilityRole="button" onPress={openHome} style={styles.button}>
        <Text style={styles.buttonText}>{t("openMappedHome")}</Text>
      </Pressable>
    );
  } else content = <Text style={styles.warning}>{t("mappingUnavailable")}</Text>;
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t("mapping")}</Text>
      <Text style={styles.mono}>{paseoWorkspaceId}</Text>
      {mapping ? (
        <View style={styles.stack}>
          <Text style={styles.text}>{t("mappedTo", { workspaceId: mapping.pmWorkspaceId })}</Text>
          {mapping.pmProjectId ? (
            <Text style={styles.muted}>
              {t("mappedProject", { projectId: mapping.pmProjectId })}
            </Text>
          ) : null}
        </View>
      ) : null}
      {content}
    </View>
  );
}

interface SessionCardProps {
  session: PmSession | null;
  sessionError: string | null;
  styles: OverviewStyles;
  onSignIn: (() => void) | null;
}

function SessionCard({ session, sessionError, styles, onSignIn }: SessionCardProps) {
  const { t } = useTranslation(messages);
  let content;
  if (onSignIn) {
    content = (
      <View style={styles.stack}>
        <Text style={styles.muted}>{t("signedOut")}</Text>
        <Pressable accessibilityRole="button" onPress={onSignIn} style={styles.button}>
          <Text style={styles.buttonText}>{t("signIn")}</Text>
        </Pressable>
      </View>
    );
  } else if (session === null && !sessionError)
    content = <Text style={styles.muted}>{t("loading")}</Text>;
  else if (sessionError) content = <Text style={styles.error}>{sessionError}</Text>;
  else if (session?.configured === false) {
    content = (
      <View style={styles.stack}>
        <Text style={styles.warning}>{t("setupTitle")}</Text>
        <Text style={styles.muted}>{t("setupHint")}</Text>
      </View>
    );
  } else if (session?.actor) {
    content = (
      <Text style={styles.text}>
        {t("signedInAs", { name: session.actor.name, email: session.actor.email })}
      </Text>
    );
  } else if (session?.error) {
    content = (
      <View style={styles.stack}>
        <Text style={styles.error}>{t("actorError")}</Text>
        <Text style={styles.mono}>
          {session.error.kind} · {session.error.code}
        </Text>
        <Text style={styles.error}>{session.error.message}</Text>
      </View>
    );
  } else content = <Text style={styles.error}>{t("actorError")}</Text>;
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t("authentication")}</Text>
      {content}
    </View>
  );
}

interface WorkspaceRowProps {
  workspace: PmWorkspace;
  selected: boolean;
  styles: OverviewStyles;
  onSelect(workspaceId: string): void;
}

function WorkspaceRow({ workspace, selected, styles, onSelect }: WorkspaceRowProps) {
  const { t } = useTranslation(messages);
  const press = useCallback(() => onSelect(workspace.id), [onSelect, workspace.id]);
  const projectCount = workspace.projectIds?.length ?? null;
  let projectLabel = "—";
  if (projectCount !== null) projectLabel = t("projectCount", { count: projectCount });
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={selected ? styles.listRowSelected : styles.listRow}
    >
      <Text style={styles.text}>{workspace.name}</Text>
      <Text style={styles.mono}>
        {t("idLabel")}: {workspace.id}
      </Text>
      <Text style={styles.muted}>{projectLabel}</Text>
    </Pressable>
  );
}

interface WorkspaceListProps {
  workspaces: PmWorkspace[] | null;
  loading: boolean;
  error: string | null;
  selectedWorkspaceId: string | null;
  styles: OverviewStyles;
  onSelect(workspaceId: string): void;
}

function WorkspaceList({
  workspaces,
  loading,
  error,
  selectedWorkspaceId,
  styles,
  onSelect,
}: WorkspaceListProps) {
  const { t } = useTranslation(messages);
  let content;
  if (error) content = <Text style={styles.error}>{error}</Text>;
  else if (loading || !workspaces) content = <Text style={styles.muted}>{t("loading")}</Text>;
  else if (workspaces.length === 0)
    content = <Text style={styles.muted}>{t("workspacesEmpty")}</Text>;
  else {
    content = workspaces.map((workspace) => (
      <WorkspaceRow
        key={workspace.id}
        workspace={workspace}
        selected={workspace.id === selectedWorkspaceId}
        styles={styles}
        onSelect={onSelect}
      />
    ));
  }
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t("workspaces")}</Text>
      {content}
    </View>
  );
}

interface ProjectRowProps {
  project: PmProject;
  selected: boolean;
  styles: OverviewStyles;
  onToggle(projectId: string): void;
}

function ProjectRow({ project, selected, styles, onToggle }: ProjectRowProps) {
  const { t } = useTranslation(messages);
  const press = useCallback(() => onToggle(project.id), [onToggle, project.id]);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={selected ? styles.listRowSelected : styles.listRow}
    >
      <Text style={styles.text}>{project.title}</Text>
      <Text style={styles.mono}>
        {t("idLabel")}: {project.id}
      </Text>
      <View style={styles.row}>
        {project.status ? <Text style={styles.muted}>{project.status}</Text> : null}
        {project.archived ? <Text style={styles.warning}>{t("archived")}</Text> : null}
      </View>
    </Pressable>
  );
}

interface ProjectListProps {
  projects: PmProject[] | null;
  loading: boolean;
  error: string | null;
  truncated: boolean;
  selectedProjectId: string | null;
  styles: OverviewStyles;
  onToggle(projectId: string): void;
}

function ProjectList({
  projects,
  loading,
  error,
  truncated,
  selectedProjectId,
  styles,
  onToggle,
}: ProjectListProps) {
  const { t } = useTranslation(messages);
  let content;
  if (error) content = <Text style={styles.error}>{error}</Text>;
  else if (loading || !projects) content = <Text style={styles.muted}>{t("loading")}</Text>;
  else if (projects.length === 0) content = <Text style={styles.muted}>{t("projectsEmpty")}</Text>;
  else {
    content = projects.map((project) => (
      <ProjectRow
        key={project.id}
        project={project}
        selected={project.id === selectedProjectId}
        styles={styles}
        onToggle={onToggle}
      />
    ));
  }
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t("projects")}</Text>
      {content}
      {truncated ? <Text style={styles.muted}>{t("projectsTruncated")}</Text> : null}
    </View>
  );
}

interface PageRowProps {
  page: PmPageLink;
  locale: string;
  styles: OverviewStyles;
  onOpen(url: string): void;
}

function PageRow({ page, locale, styles, onOpen }: PageRowProps) {
  const { t } = useTranslation(messages);
  const disabled = page.missingParams.length > 0 || !page.url;
  const press = useCallback(() => {
    if (page.url) onOpen(page.url);
  }, [onOpen, page.url]);
  const title = locale.startsWith("zh") ? page.title.zh : page.title.en;
  let subtitle = null;
  if (page.missingParams.length > 0) {
    subtitle = (
      <Text style={styles.muted}>
        {t("missingParams", { params: page.missingParams.join(", ") })}
      </Text>
    );
  } else if (page.url) subtitle = <Text style={styles.mono}>{page.url}</Text>;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      style={disabled ? styles.pageRowDisabled : styles.pageRow}
    >
      <Text style={styles.text}>{title}</Text>
      {subtitle}
    </Pressable>
  );
}

interface PagesCardProps {
  pages: PmPageLink[] | null;
  loading: boolean;
  error: string | null;
  selectedWorkspaceId: string | null;
  styles: OverviewStyles;
  onOpen(url: string): void;
}

function PagesCard({ pages, loading, error, selectedWorkspaceId, styles, onOpen }: PagesCardProps) {
  const { t, locale } = useTranslation(messages);
  let content;
  if (error) content = <Text style={styles.error}>{error}</Text>;
  else if (loading || !pages) content = <Text style={styles.muted}>{t("loading")}</Text>;
  else if (pages.length === 0) content = <Text style={styles.muted}>{t("pagesEmpty")}</Text>;
  else {
    const labels: Record<PmPageLink["group"], string> = {
      entry: t("groupEntry"),
      account: t("groupAccount"),
      workspace: t("groupWorkspace"),
      project: t("groupProject"),
      agent: t("groupAgent"),
      system: t("groupSystem"),
    };
    content = PAGE_GROUPS.map((group) => {
      const groupPages = pages.filter((page) => page.group === group);
      if (groupPages.length === 0) return null;
      return (
        <View key={group} style={styles.pageGroup}>
          <Text style={styles.label}>{labels[group]}</Text>
          {groupPages.map((page) => (
            <PageRow key={page.id} page={page} locale={locale} styles={styles} onOpen={onOpen} />
          ))}
        </View>
      );
    });
  }
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t("pages")}</Text>
      {selectedWorkspaceId ? null : <Text style={styles.muted}>{t("selectWorkspace")}</Text>}
      {content}
    </View>
  );
}

export function PmOverview(props: PmOverviewProps) {
  const settings = useSettings(pmConnection);
  const connection = settings.status === "ready" ? settings.values : null;
  const settingsError =
    settings.status === "error" || settings.status === "invalid" ? settings.error : null;
  return (
    <OverviewScreen
      key={connection?.baseUrl}
      {...props}
      connection={connection}
      settingsError={settingsError}
    />
  );
}

interface OverviewScreenProps extends PmOverviewProps {
  connection: PmConnectionValues | null;
  settingsError: string | null;
}

function useOverviewMapping(
  connection: PmConnectionValues | null,
  paseoWorkspaceId: string | null,
  data: { baseUrl: string | null; browser: PmBrowser | null; workspaces: PmWorkspace[] | null },
) {
  const pagesRpc = useRpc(pmPagesRpc);
  const mapping =
    connection?.mappings.find((item) => item.paseoWorkspaceId === paseoWorkspaceId) ?? null;
  const mappedWorkspace =
    data.browser && mapping
      ? data.workspaces?.find((item) => item.id === mapping.pmWorkspaceId)
      : null;
  const showMapping = !!paseoWorkspaceId && !!data.baseUrl && (!data.browser || !!mappedWorkspace);
  let visibleMapping = mapping;
  if (mappedWorkspace && mapping?.pmProjectId) {
    const grants = mappedWorkspace.projectIds;
    const readable = mappedWorkspace.capabilities.includes("domain.read");
    if (!readable || (grants && !grants.includes(mapping.pmProjectId))) {
      visibleMapping = { ...mapping, pmProjectId: null };
    }
  }
  const home = useQuery({
    ...overviewQuery,
    queryKey: ["pm-overview", "mapped-home", data.baseUrl, mapping?.pmWorkspaceId],
    enabled: showMapping && !!mapping,
    queryFn: async () => {
      const output = await pagesRpc({ workspaceId: mapping?.pmWorkspaceId });
      return output.pages.find((page) => page.id === "workspace-home")?.url ?? null;
    },
  });

  const mappedHome = useMemo(
    () => ({
      loading: home.isFetching,
      url: home.data ?? null,
      error: home.error?.message ?? null,
    }),
    [home.data, home.error, home.isFetching],
  );
  return { showMapping, visibleMapping, mappedHome };
}

function OverviewScreen({
  client,
  theme,
  layout,
  params,
  navigation,
  connection,
  settingsError,
}: OverviewScreenProps) {
  const styles = useOverviewStyles(theme, layout.compact);
  const openMode = connection?.openMode ?? "external";
  const paseoWorkspaceId = params.paseoWorkspaceId ?? null;
  const data = useOverviewData(connection?.baseUrl ?? null);
  const [openError, setOpenError] = useState<string | null>(null);
  const { t } = useTranslation(messages);
  const { showMapping, visibleMapping, mappedHome } = useOverviewMapping(
    connection,
    paseoWorkspaceId,
    data,
  );
  const openBrowser = navigation?.openBrowser;
  const openUrl = useCallback(
    (url: string) => {
      setOpenError(null);
      if (!data.browser && openBrowser && openMode === "workspace-browser" && paseoWorkspaceId) {
        try {
          openBrowser({ url, workspaceId: paseoWorkspaceId });
          return;
        } catch (error) {
          setOpenError(errorMessage(error));
        }
      }
      const target = data.browser ? data.browser.pageUrl(url) : url;
      void openExternalUrl(target).catch((error: unknown) => setOpenError(errorMessage(error)));
    },
    [data.browser, openBrowser, openMode, paseoWorkspaceId],
  );

  const openSettings = useCallback(() => {
    client.openSettings("connection");
  }, [client]);

  const pmBaseUrl = data.baseUrl;
  const openPm = useCallback(() => {
    if (data.browser) openUrl(`${data.browser.appOrigin}/pm/`);
    else if (pmBaseUrl) openUrl(pmBaseUrl);
  }, [data.browser, openUrl, pmBaseUrl]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>{t("title")}</Text>
        <View style={styles.spacer} />
        <Pressable accessibilityRole="button" onPress={openSettings} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>{t("settings")}</Text>
        </Pressable>
      </View>
      <StatusCard
        status={data.status}
        loading={data.statusLoading}
        statusError={data.statusError}
        settingsError={settingsError}
        openError={openError}
        baseUrl={pmBaseUrl}
        styles={styles}
        onOpen={openPm}
        onRefresh={data.refresh}
      />
      {showMapping && paseoWorkspaceId ? (
        <MappingCard
          paseoWorkspaceId={paseoWorkspaceId}
          mapping={visibleMapping}
          mappedHome={mappedHome}
          styles={styles}
          onOpen={openUrl}
          onOpenSettings={openSettings}
        />
      ) : null}
      <SessionCard
        session={data.session}
        sessionError={data.sessionError ?? settingsError}
        styles={styles}
        onSignIn={data.signedOut ? openPm : null}
      />
      {data.session?.actor ? (
        <WorkspaceList
          workspaces={data.workspaces}
          loading={data.workspacesLoading}
          error={data.workspacesError}
          selectedWorkspaceId={data.selectedWorkspaceId}
          styles={styles}
          onSelect={data.selectWorkspace}
        />
      ) : null}
      {data.session?.actor && data.selectedWorkspaceId ? (
        <ProjectList
          projects={data.projects}
          loading={data.projectsLoading}
          error={data.projectsError}
          truncated={data.projectsTruncated}
          selectedProjectId={data.selectedProjectId}
          styles={styles}
          onToggle={data.toggleProject}
        />
      ) : null}
      <PagesCard
        pages={data.pages}
        loading={data.pagesLoading}
        error={data.pagesError}
        selectedWorkspaceId={data.selectedWorkspaceId}
        styles={styles}
        onOpen={openUrl}
      />
    </ScrollView>
  );
}
