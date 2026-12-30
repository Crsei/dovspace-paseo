import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Href, useRoute, useRouter } from "expo-router";
import { useIsFocused, type RouteProp } from "expo-router/react-navigation";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { z } from "zod";
import { AnimatedDovspaceLogo } from "@/components/icons/animated-dovspace-logo";
import { Button } from "@/components/ui/button";
import { handleEmbeddedShortcut } from "@/keyboard/internal/embedded-shortcuts";
import { setCommandCenterFocusRestoreElement } from "@/utils/command-center-focus-restore";
import { pluginRegistry } from "@/plugins/registry";
import { isWorkbenchChatRoute, parsePluginSurfaceRoute } from "@/plugins/routes";
import type { Theme } from "@/styles/theme";
import {
  buildSettingsHostRoute,
  buildSettingsSectionRoute,
  isPmSettingsSection,
  PM_SETTINGS_SECTIONS,
  type PmSettingsSection,
} from "@/utils/host-routes";
import { useHostChooser } from "@/hosts/host-chooser";
import {
  useHosts,
  useHostRegistryStatus,
  useHostRuntimeConnectionStatuses,
} from "@/runtime/host-runtime";
import { ProjectAgentHost } from "./project-agent-host.web";
import { PageComposer } from "./page-composer.web";
import { PresentationLauncher } from "./presentation/launcher.web";
import { pmGatewayOrigin } from "./gateway";
import { isPmPagePath } from "./links";
import { openWorkbenchChat } from "./workbench-chat-entry";
import { ExecutionHost } from "./execution-host.web";
import { registerPmNavigation } from "./navigate";
import { pageTitles, pmPage } from "./page-tabs";
import { useWorkbenchNavigation, useWorkbenchPages } from "./page-store";

const LOAD_INDICATOR_DELAY_MS = 150;
const LOAD_TIMEOUT_MS = 20_000;
// Transparent so the themed host surface behind it shows through before PM paints.
const frameStyle = {
  flex: 1,
  minHeight: 0,
  border: "none",
  backgroundColor: "transparent",
} as const;
const hiddenFrameStyle = { ...frameStyle, visibility: "hidden" } as const;

/**
 * PM's semantic variables, expressed through Paseo's theme. PM reads these from
 * `documentElement` while embedded, so its pages follow the host scheme and accent.
 */
function pmThemeVars(theme: Theme): Record<string, string> {
  return {
    "--background": theme.colors.surfaceSidebar,
    "--pm-workbench-shell": theme.colors.surfaceWorkbenchShell,
    "--pm-workbench-paper": theme.colors.surfaceWorkbench,
    "--surface": theme.colors.surface0,
    "--surface-raised": theme.colors.surface1,
    "--card": theme.colors.surface0,
    "--card-foreground": theme.colors.foreground,
    "--secondary": theme.colors.surface1,
    "--secondary-foreground": theme.colors.foreground,
    "--muted": theme.colors.surface1,
    "--popover": theme.colors.surface0,
    "--popover-foreground": theme.colors.foreground,
    "--surface-hover": theme.colors.surface2,
    "--surface-pressed": theme.colors.surface3,
    "--surface-sidebar-hover": theme.colors.surfaceSidebarHover ?? theme.colors.surface2,
    "--foreground": theme.colors.foreground,
    "--text-secondary": theme.colors.foregroundMuted,
    "--text-muted": theme.colors.foregroundExtraMuted,
    "--muted-foreground": theme.colors.foregroundMuted,
    "--border": theme.colors.border,
    "--border-hover": theme.colors.borderAccent,
    "--accent": theme.colors.accent,
    "--primary": theme.colors.accent,
    "--primary-foreground": theme.colors.accentForeground ?? theme.colors.surface0,
    "--accent-foreground": theme.colors.accentForeground ?? theme.colors.surface0,
    "--brand": theme.colors.accent,
    "--brand-foreground": theme.colors.accentForeground ?? theme.colors.surface0,
    "--ring": theme.colors.accent,
    "--focus": theme.colors.accent,
    "--success": theme.colors.statusSuccess,
    "--warning": theme.colors.statusWarning,
    "--destructive": theme.colors.statusDanger,
    "--agent": theme.colors.statusMerged,
    "--font-sans": theme.fontFamily.ui,
    "--font-mono": theme.fontFamily.mono,
    "--control-radius": "6px",
    "--radius-module-value": "12px",
    "--radius-panel-value": "16px",
    "--radius-popover-value": "8px",
    "--pill-radius": "999px",
  };
}

/** Theme the document announced by PM without changing its standalone preferences. */
function PmThemeSync({
  documentElement,
  scheme,
  palette,
  vars,
}: {
  documentElement: HTMLElement;
  scheme: "light" | "dark";
  palette: Theme["pmPalette"];
  vars: Record<string, string>;
}) {
  useLayoutEffect(() => {
    let frame = 0;
    const apply = () => {
      documentElement.classList.toggle("dark", scheme === "dark");
      if (palette) documentElement.dataset.pmPalette = palette;
      else delete documentElement.dataset.pmPalette;
      documentElement.style.colorScheme = scheme;
      for (const [name, value] of Object.entries(vars)) {
        if (documentElement.style.getPropertyValue(name) !== value) {
          documentElement.style.setProperty(name, value);
        }
      }
    };
    apply();
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    });
    observer.observe(documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-pm-font", "data-pm-accent"],
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [documentElement, scheme, palette, vars]);
  return null;
}

export const ThemedPmThemeSync = withUnistyles(PmThemeSync, (theme) => ({
  scheme: theme.colorScheme,
  palette: theme.pmPalette,
  vars: pmThemeVars(theme),
}));

type PmEmbedMessage =
  | { type: "pm:ready" }
  | { type: "pm:host-setup" }
  | {
      type: "pm:route";
      path: string;
      title?: string;
      titles?: z.infer<typeof pageTitles>;
      projectTitle?: string;
      settingsSection?: PmSettingsSection;
    }
  | { type: "pm:settings"; section: "general" | "appearance" | "sidebar" }
  | { type: "pm:auth"; actorId: string }
  | { type: "pm:logout" }
  | { type: "pm:unauthorized"; status: number }
  | { type: "pm:workspace-lost" }
  | { type: "pm:error"; message: string }
  | { type: "pm:exit" };

function safePmPath(value: string | string[] | undefined): string {
  const path = Array.isArray(value) ? value[0] : value;
  return path && isPmPagePath(path) ? path : "/pm/";
}

const pmEmbedEnvelope = z.object({
  source: z.literal("dovspace-pm"),
  version: z.literal(1),
  type: z.string(),
  path: z.string().optional(),
  title: z.string().optional(),
  titles: pageTitles.optional(),
  projectTitle: z.string().optional(),
  settingsSection: z.enum(PM_SETTINGS_SECTIONS).optional(),
  section: z.enum(["general", "appearance", "sidebar"]).optional(),
  actorId: z.string().optional(),
  status: z.number().optional(),
  message: z.string().optional(),
});

function readMessage(event: MessageEvent, frame: HTMLIFrameElement | null): PmEmbedMessage | null {
  if (!frame || event.source !== frame.contentWindow || event.origin !== window.location.origin)
    return null;
  const parsed = pmEmbedEnvelope.safeParse(event.data);
  if (!parsed.success) return null;
  const data = parsed.data;
  switch (data.type) {
    case "pm:ready":
    case "pm:host-setup":
      return { type: data.type };
    case "pm:route":
      return data.path !== undefined
        ? {
            type: "pm:route",
            path: data.path,
            title: data.title,
            titles: data.titles,
            projectTitle: data.projectTitle,
            settingsSection: data.settingsSection,
          }
        : null;
    case "pm:settings":
      return data.section ? { type: "pm:settings", section: data.section } : null;
    case "pm:auth":
      return data.actorId !== undefined ? { type: "pm:auth", actorId: data.actorId } : null;
    case "pm:logout":
      return { type: "pm:logout" };
    case "pm:unauthorized":
      return { type: "pm:unauthorized", status: data.status ?? 401 };
    case "pm:workspace-lost":
      return { type: "pm:workspace-lost" };
    case "pm:error":
      return { type: "pm:error", message: (data.message ?? "").slice(0, 500) };
    case "pm:exit":
      return { type: "pm:exit" };
    default:
      return null;
  }
}

function routeSettingsPage(
  router: ReturnType<typeof useRouter>,
  path: string,
  section: PmSettingsSection | undefined,
  target: PmSettingsSection | undefined,
) {
  if (target && !section) {
    router.replace({ pathname: "/settings/[section]", params: { section: target, pmPath: path } });
  } else if (target) {
    router.setParams({ section: target, pmPath: path });
  } else if (/^\/pm\/?(?:[?#]|$)|^\/pm\/register(?:[?#]|$)/.test(path)) {
    // The PM chooser and sign-in stay in the requested settings group.
    router.setParams({ pmPath: path });
  } else {
    router.replace({ pathname: "/project-management", params: { pmPath: path } });
  }
}

function usePmHostConnection(focused: boolean, settingsSection?: PmSettingsSection) {
  const chooseHost = useHostChooser();
  const router = useRouter();
  const { t } = useTranslation();
  const hosts = useHosts();
  const registry = useHostRegistryStatus();
  const ids = useMemo(() => hosts.map((host) => host.serverId), [hosts]);
  const statuses = useHostRuntimeConnectionStatuses(ids);
  const unpaired = registry === "ready" && ids.length === 0;
  const offline =
    ids.length > 0 &&
    ids.every((id) => {
      const status = statuses.get(id);
      return status === "offline" || status === "error";
    });
  const openHostSetup = useCallback(() => {
    if (!focused || settingsSection || (!unpaired && !offline)) return;
    chooseHost({
      title: t("importSession.chooseHostTitle"),
      onChooseHost: (serverId) => router.push(buildSettingsHostRoute(serverId)),
    });
  }, [chooseHost, focused, offline, router, settingsSection, t, unpaired]);
  if (unpaired) return { hostState: "unpaired", openHostSetup };
  return { hostState: offline ? "offline" : undefined, openHostSetup };
}

/**
 * Same-origin PM embed for Web and Electron. PM keeps its own session; this frame
 * only hosts it and mirrors route/auth announcements into Paseo state. The
 * sandbox must retain `allow-same-origin` or PM's HttpOnly cookie never reaches it.
 */
export function PmContainer() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  // The router has decoded the outer search string. useLocalSearchParams decodes
  // it again, turning an escaped # or & in PM's returnTo into a new URL delimiter.
  const { name, params } = useRoute<
    RouteProp<{
      "project-management": { pmPath?: string | string[] } | undefined;
      "settings/[section]": { section: string; pmPath?: string | string[] };
    }>
  >();
  const section =
    name === "settings/[section]" && params && "section" in params ? params.section : undefined;
  const settingsSection = section && isPmSettingsSection(section) ? section : undefined;
  const pmPath = params?.pmPath;
  const focused = useIsFocused();
  const integrated = useWorkbenchNavigation();
  const { hostState, openHostSetup } = usePmHostConnection(focused, settingsSection);
  const lastPage = useRef<ReturnType<typeof pmPage>>(null);
  const resumePath = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(() => ({ key: 0, src: safePmPath(pmPath) }));
  const [readyDocument, setReadyDocument] = useState<Document | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [workspaceLost, setWorkspaceLost] = useState(false);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const loadError = t("pmContainer.loadFailed", {
    defaultValue: "Could not load Project Management.",
  });
  const backLabel = t("pmContainer.backToPaseo", { defaultValue: "Back to Paseo" });

  const retry = useCallback(() => {
    setReadyDocument(null);
    setLoadFailed(false);
    setSessionError(null);
    setWorkspaceLost(false);
    setAttempt(({ key }) => ({ key: key + 1, src: safePmPath(pmPath) }));
  }, [pmPath]);
  const backToPaseo = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);

  useEffect(() => {
    if (readyDocument || loadFailed) return;
    const timer = window.setTimeout(() => setLoadFailed(true), LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [attempt, readyDocument, loadFailed]);

  const navigate = useCallback(
    (path: string) => {
      if (readyDocument?.defaultView && !loadFailed) {
        readyDocument.defaultView.postMessage(
          { type: "paseo:pm-navigate", path },
          window.location.origin,
        );
      } else {
        setSessionError(null);
        setLoadFailed(false);
        setReadyDocument(null);
        setAttempt(({ key }) => ({ key: key + 1, src: path }));
      }
    },
    [readyDocument, loadFailed],
  );

  useLayoutEffect(() => {
    if (!integrated || settingsSection) return;
    // Opening a plugin from PM can leave its host stack above a live PM frame.
    // Unwind to that frame before switching tabs, rather than stacking iframes.
    if (!focused)
      return registerPmNavigation((path) => {
        resumePath.current = path;
        router.dismissTo({ pathname: "/project-management", params: { pmPath: path } } as Href);
      });
    const path = resumePath.current;
    resumePath.current = null;
    if (path && path !== lastPage.current?.path) navigate(path);
    else if (lastPage.current) useWorkbenchPages.getState().visit(lastPage.current);
    return registerPmNavigation(navigate);
  }, [focused, integrated, navigate, router, settingsSection]);

  useLayoutEffect(() => {
    const onRoute = (message: Extract<PmEmbedMessage, { type: "pm:route" }>) => {
      if (message.settingsSection || settingsSection) {
        if (focused && isPmPagePath(message.path)) {
          routeSettingsPage(router, message.path, settingsSection, message.settingsSection);
        }
        return;
      }
      const page = pmPage(
        message.path,
        message.title || t("shell.commandCenter.projectManagement"),
        message.projectTitle,
        message.titles,
      );
      if (!page) return;
      lastPage.current = page;
      if (!focused) return;
      if (integrated) useWorkbenchPages.getState().visit(page);
      router.setParams({ pmPath: page.path });
    };
    const onMessage = (event: MessageEvent) => {
      const message = readMessage(event, frame.current);
      if (!message) return;
      switch (message.type) {
        case "pm:ready": {
          const document = frame.current?.contentDocument;
          if (document) {
            setReadyDocument(document);
            setLoadFailed(false);
            setSessionError(null);
          }
          return;
        }
        case "pm:host-setup":
          openHostSetup();
          return;
        case "pm:settings": {
          if (!focused) return;
          const target = buildSettingsSectionRoute(message.section);
          if (settingsSection) router.replace(target);
          else router.push(target);
          return;
        }
        case "pm:route":
          return onRoute(message);
        case "pm:auth":
          if (focused && integrated) useWorkbenchPages.getState().identify(message.actorId);
          setSessionError(null);
          window.dispatchEvent(
            new CustomEvent("pm-session-changed", { detail: { actorId: message.actorId } }),
          );
          return;
        case "pm:logout":
        case "pm:unauthorized":
          lastPage.current = null;
          window.dispatchEvent(new Event("pm-session-cleared"));
          setWorkspaceLost(false);
          return;
        case "pm:workspace-lost":
          lastPage.current = null;
          useWorkbenchPages.getState().clearPm();
          setWorkspaceLost(true);
          return;
        case "pm:error":
          setSessionError(message.message || loadError);
          return;
        case "pm:exit":
          window.dispatchEvent(new Event("pm-workspace-changed"));
          backToPaseo();
          return;
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [backToPaseo, router, loadError, focused, integrated, settingsSection, t, openHostSetup]);

  // A keyboard event cannot bubble out of an iframe. Run the user's host
  // bindings before PM's local palette, leaving unmatched keys to PM.
  useEffect(() => {
    const view = readyDocument?.defaultView;
    if (!integrated || !focused || !view || !readyDocument) return;
    const handle = (event: KeyboardEvent) => {
      const element = readyDocument.activeElement;
      const handled = handleEmbeddedShortcut({
        event,
        focusScope: element?.closest("textarea,input,[contenteditable=true]")
          ? "editable"
          : "other",
        captureFocusRestore: () =>
          setCommandCenterFocusRestoreElement(
            element instanceof view.HTMLElement ? element : frame.current,
          ),
      });
      if (handled) event.stopImmediatePropagation();
    };
    view.addEventListener("keydown", handle, true);
    return () => view.removeEventListener("keydown", handle, true);
  }, [integrated, focused, readyDocument]);

  // PM targets a new tab for links out of its frame. A plain click on a local
  // Workbench surface can use the parent router without nesting another Paseo.
  useEffect(() => {
    const view = readyDocument?.defaultView;
    if (!view || !readyDocument) return;
    const openWorkbench = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      if (!(event.target instanceof view.Element)) return;
      const link = event.target.closest<HTMLAnchorElement>(
        'a[target="_blank"][href]:not([download])',
      );
      if (!link || link.origin !== window.location.origin) return;
      const route = parsePluginSurfaceRoute(link.pathname);
      if (route?.pluginId !== "dovspace-workbench" || route.identity.kind !== "surface") return;
      event.preventDefault();
      window.dispatchEvent(new Event("pm-workspace-changed"));
      if (!link.search && isWorkbenchChatRoute(route.pluginId, route.identity, {})) {
        const installed = pluginRegistry
          .getSnapshot()
          .some((plugin) => plugin.serverId === route.serverId && plugin.id === route.pluginId);
        if (installed && openWorkbenchChat(route.serverId)) return;
      }
      router.push(`${link.pathname}${link.search}${link.hash}` as Href);
    };
    readyDocument.addEventListener("click", openWorkbench);
    return () => readyDocument.removeEventListener("click", openWorkbench);
  }, [readyDocument, router]);

  const onFrameLoad = useCallback(() => {
    // Even a gateway error document fires `load`. Only PM's handshake is success.
    const document = frame.current?.contentDocument;
    setReadyDocument((previous) => (previous === document ? previous : null));
    if (!document || document.contentType !== "text/html") setLoadFailed(true);
  }, []);
  const error = loadFailed ? loadError : sessionError;

  return (
    <View style={styles.root}>
      {workspaceLost && (
        <Text style={styles.warning} role="status">
          {t("pmContainer.workspaceLost", {
            defaultValue: "Access to this workspace was removed in Project Management.",
          })}
        </Text>
      )}
      {error ? (
        <View style={readyDocument ? styles.error : styles.overlay}>
          <Text style={readyDocument ? styles.errorText : styles.statusText} role="alert">
            {error}
          </Text>
          <View style={styles.actions}>
            <Button variant="secondary" size="sm" onPress={backToPaseo}>
              {backLabel}
            </Button>
            <Button variant="secondary" size="sm" onPress={retry}>
              {t("common.actions.reload")}
            </Button>
          </View>
        </View>
      ) : (
        !readyDocument && <PmLoading backLabel={backLabel} onBack={backToPaseo} />
      )}
      {/* eslint-disable eslint-plugin-react/iframe-missing-sandbox -- PM must keep its HttpOnly session and run its own bundle; the frame is same-origin and trusted. */}
      <iframe
        data-pm-theme="paseo"
        data-pm-host={hostState}
        data-pm-studio-origin={pmGatewayOrigin ?? process.env.EXPO_PUBLIC_PM_URL?.trim()}
        data-pm-locale={i18n.language === "zh-CN" ? "zh-CN" : "en"}
        data-pm-settings={settingsSection}
        data-pm-navigation={integrated ? "tabs" : undefined}
        key={attempt.key}
        ref={frame}
        title={t("pmContainer.title", { defaultValue: "Project Management" })}
        src={attempt.src}
        style={readyDocument ? frameStyle : hiddenFrameStyle}
        sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
        allow="clipboard-read; clipboard-write"
        onLoad={onFrameLoad}
      />
      {/* eslint-enable eslint-plugin-react/iframe-missing-sandbox */}
      {readyDocument && (
        <PmConnections
          frameDocument={readyDocument}
          active={!error && !workspaceLost}
          integrated={integrated}
          path={safePmPath(pmPath)}
          navigate={navigate}
        />
      )}
    </View>
  );
}

function PmConnections({
  frameDocument,
  active,
  integrated,
  path,
  navigate,
}: {
  frameDocument: Document;
  active: boolean;
  integrated: boolean;
  path: string;
  navigate: (path: string) => void;
}) {
  const focused = useIsFocused();
  return (
    <>
      <ThemedPmThemeSync documentElement={frameDocument.documentElement} />
      {active && <ProjectAgentHost frameDocument={frameDocument} />}
      {active && integrated && focused && <PageComposer path={path} />}
      {active && focused && (
        <PresentationLauncher
          key={path}
          path={path}
          frameDocument={frameDocument}
          navigate={navigate}
        />
      )}
      {active && integrated && focused && <ExecutionHost frameDocument={frameDocument} />}
    </>
  );
}

function PmLoading({ backLabel, onBack }: { backLabel: string; onBack: () => void }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), LOAD_INDICATOR_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View role="progressbar" accessibilityLabel={t("common.states.loading")}>
        <AnimatedDovspaceLogo />
      </View>
      <View style={styles.loadingBack}>
        <Button variant="ghost" size="sm" onPress={onBack}>
          {backLabel}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: { flex: 1, position: "relative", backgroundColor: theme.colors.surface0 },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[3],
    padding: theme.spacing[4],
    backgroundColor: theme.colors.surface0,
  },
  loadingBack: {
    position: "absolute",
    bottom: theme.spacing[6],
  },
  statusText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: theme.spacing[2],
  },
  warning: {
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    color: theme.colors.foreground,
    backgroundColor: theme.colors.surface1,
    fontSize: theme.fontSize.sm,
  },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
  },
  errorText: { flex: 1, color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
}));
