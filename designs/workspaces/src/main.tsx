import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronsUpDown,
  ChevronRight,
  FileX,
  Grid2X2,
  History,
  Keyboard,
  LayoutGrid,
  List,
  LoaderCircle,
  PanelLeft,
  RotateCcw,
  Search,
  Star,
} from "lucide-react";
import routes from "./routes.json";
import { categories, Shell, type Route, type Theme } from "./shell";
import { categoryIcon, editorFor, matches, navigate, pathFor } from "./catalog";
import { Button, Header, Menu, Modal, Tool, Toast } from "./ui";
import { readLocal, clearWorkspace, writeLocal } from "./history";
import "./ui.css";
import "./site.css";

const commandKey = /Mac|iPad|iPhone/.test(navigator.platform) ? "⌘" : "Ctrl";
const navBreakpoint = matchMedia("(max-width: 960px)");
const systemTheme = matchMedia("(prefers-color-scheme:dark)");
const mount = document.getElementById("root")!;
const pageSlug = () => location.pathname.replace(/^\/workspaces\/?/, "").replace(/\/$/, "");
if (location.pathname === "/") history.replaceState({}, "", pathFor(""));
function loadTheme(): Theme {
  const name = localStorage.getItem("ws:theme");
  return name === "light" || name === "dark" ? name : "system";
}
function pageTitle(route: Route | undefined) {
  return route ? route.name + " · Workspaces" : "Workspaces";
}
function persistList(key: string, entry: string) {
  const list = [entry, ...readLocal<string[]>(key, []).filter((v) => v !== entry)].slice(0, 12);
  writeLocal(key, list);
  return list;
}

function Nav({
  route,
  close,
  search,
  reset,
  shortcuts,
  toggle,
}: {
  route: Route | undefined;
  close: () => void;
  search: () => void;
  reset: () => void;
  shortcuts: () => void;
  toggle: () => void;
}) {
  const [expanded, expand] = useState<string[]>(route ? [route.category] : []);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (route)
      expand((previous) =>
        previous.includes(route.category) ? previous : [...previous, route.category],
      );
  }, [route]);
  useEffect(() => {
    nav.current?.querySelector("[aria-current=page]")?.scrollIntoView({ block: "nearest" });
  }, [expanded, route]);
  return (
    <>
      <div className="site-brand">
        <a href="/workspaces" onClick={close} aria-label="Workspaces home">
          <img alt="" width={32} height={32} src="/mark.svg" />
          <div>
            <strong>Workspaces</strong>
            <span>Local studio</span>
          </div>
        </a>
        <Tool label="Toggle Sidebar" icon={PanelLeft} onClick={toggle} />
      </div>
      <nav className="site-links" ref={nav} aria-label="Workspaces">
        <button type="button" className="site-row" onClick={search}>
          <Search size={16} />
          Search<kbd>{commandKey} K</kbd>
        </button>
        <a className="site-row" aria-current={!route ? "page" : undefined} href="/workspaces">
          <LayoutGrid size={16} />
          All workspaces<span>{routes.length}</span>
        </a>
        <div className="site-overline">Workspaces</div>
        {categories.map((category) => {
          const Icon = categoryIcon(category);
          const isOpen = expanded.includes(category);
          const toggleGroup = () =>
            expand(isOpen ? expanded.filter((c) => c !== category) : [...expanded, category]);
          return (
            <section key={category}>
              <button
                type="button"
                onClick={toggleGroup}
                className="site-row"
                aria-expanded={isOpen}
              >
                <Icon size={16} />
                {category}
                <ChevronRight size={16} />
              </button>
              {isOpen && (
                <div className="site-children">
                  {routes
                    .filter((r) => r.category === category)
                    .map((r) => (
                      <a
                        key={r.slug}
                        href={pathFor(r.slug)}
                        aria-current={r === route ? "page" : undefined}
                      >
                        {r.name}
                      </a>
                    ))}
                </div>
              )}
            </section>
          );
        })}
      </nav>
      <div className="site-profile">
        <Menu
          label="Workspace preferences"
          trigger={
            <>
              <span className="site-avatar">LS</span>
              <span>
                Local studio<small>On this device</small>
              </span>
              <ChevronsUpDown size={15} />
            </>
          }
          items={[
            { label: "Keyboard shortcuts", onClick: shortcuts, icon: Keyboard },
            { label: "Reset current workspace", onClick: reset, icon: RotateCcw, disabled: !route },
          ]}
        />
      </div>
    </>
  );
}

// Show all five categories near the top of the unfiltered grid. The sidebar,
// list and filtered views keep the order of the workspace navigation.
const examples = [
  "document-editor",
  "image-editor",
  "3d-modeling",
  "spreadsheet-workbench",
  "motion-design",
  "design-studio",
  "game-scene",
  "contract-redlines",
  "vector-animation",
  "release-timeline",
  "garment-design",
  "photo-development",
];
const displayOrder = [
  ...examples,
  ...routes.map((r) => r.slug).filter((slug) => !examples.includes(slug)),
];
const filters = ["All", "Favorites", "Recent", ...categories];
function Catalog() {
  const [filter, setFilter] = useState<string>(() => history.state?.filter || "All");
  const [query, search] = useState<string>(() => history.state?.query || "");
  const gallery = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (gallery.current) gallery.current.scrollTop = history.state?.scroll || 0;
  }, []);
  useEffect(() => {
    history.replaceState({ ...history.state, filter, query }, "");
  }, [filter, query]);
  function rememberPosition() {
    if (gallery.current)
      history.replaceState({ ...history.state, scroll: gallery.current.scrollTop }, "");
  }

  const [list, setList] = useState(() => readLocal("ws:list", false));
  const [favorites, update] = useState(() => readLocal<string[]>("ws:favorites", []));
  const recent = readLocal<string[]>("ws:recent", []);
  function favorite(slug: string) {
    const next = favorites.includes(slug)
      ? favorites.filter((s) => s !== slug)
      : [...favorites, slug];
    writeLocal("ws:favorites", next);
    update(next);
  }
  function view(next: boolean) {
    setList(next);
    writeLocal("ws:list", next);
  }
  function selected(r: Route) {
    if (filter === "Recent") return recent.includes(r.slug);
    if (filter === "Favorites") return favorites.includes(r.slug);
    return filter === "All" || filter === r.category;
  }
  const results = routes.filter((r) => matches(r, query) && selected(r));
  if (!list && filter === "All" && !query)
    results.sort((a, b) => displayOrder.indexOf(a.slug) - displayOrder.indexOf(b.slug));
  if (filter === "Recent") results.sort((a, b) => recent.indexOf(a.slug) - recent.indexOf(b.slug));
  return (
    <>
      <Header
        hideHistory
        icon={Grid2X2}
        title="Workspace library"
        actions={
          <>
            <Tool label="Grid view" icon={LayoutGrid} active={!list} onClick={() => view(false)} />
            <Tool label="List view" icon={List} active={list} onClick={() => view(true)} />
            <span className="ws-divider" />
          </>
        }
      />
      <div className="ws-scroll site-gallery" ref={gallery} onClickCapture={rememberPosition}>
        <div className="site-content">
          <div className="site-hero">
            <h1>
              Workspaces <span>{results.length}</span>
            </h1>
            <label className="site-field">
              <Search size={16} />
              <input
                type="search"
                aria-label="Search workspaces"
                placeholder="Search workspaces..."
                value={query}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) navigate(results[0].slug);
                }}
              />
              <kbd>{commandKey} K</kbd>
            </label>
          </div>
          <select
            aria-label="Filter category"
            className="ws-input site-filter-select"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {filters.map((f) => (
              <option key={f} value={f}>
                {f === "All" ? "All categories" : f}
              </option>
            ))}
          </select>
          <div className="site-filters">
            {filters.map((f) => {
              const Icon = categoryIcon(f);
              return (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                >
                  {f === "Favorites" && <Star size={14} />}
                  {f === "Recent" && <History size={14} />}
                  {categories.includes(f) && <Icon size={14} />}
                  {f}
                </button>
              );
            })}
          </div>
          {results.length === 0 && (
            <div className="site-empty">
              <Search size={28} />
              <h2>
                {filter === "Favorites" && !favorites.length
                  ? "Star a workspace to keep it here"
                  : "No workspaces found"}
              </h2>
              <Button
                onClick={() => {
                  setFilter("All");
                  search("");
                }}
              >
                Show all workspaces
              </Button>
            </div>
          )}
          {results.length > 0 && (
            <div className={list ? "site-list" : "site-grid"}>
              {results.map((r, i) => {
                const Icon = categoryIcon(r.category);
                const active = favorites.includes(r.slug);
                return (
                  <div key={r.slug} className="site-card">
                    <a href={pathFor(r.slug)}>
                      {!list && (
                        <div className="site-shot">
                          <img
                            src={"/previews/" + r.slug + ".webp"}
                            loading={i < 6 ? "eager" : "lazy"}
                            alt=""
                          />
                        </div>
                      )}
                      <span className="site-label">
                        <Icon size={16} />
                        {r.name}
                      </span>
                      {list && <span className="site-category">{r.category}</span>}
                    </a>
                    <Tool
                      label={(active ? "Unstar " : "Star ") + r.name}
                      icon={Star}
                      active={active}
                      onClick={() => favorite(r.slug)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Rail({
  toggle,
  openSearch,
  shortcuts,
  reset,
  route,
}: {
  toggle: () => void;
  openSearch: () => void;
  shortcuts: () => void;
  reset: () => void;
  route?: Route;
}) {
  return (
    <nav className="site-rail" aria-label="Collapsed workspace navigation">
      <a href="/workspaces" aria-label="Workspaces home">
        <img src="/mark.svg" alt="" width={30} height={30} />
      </a>
      <Tool icon={PanelLeft} label="Toggle Sidebar" onClick={toggle} />
      <Tool icon={Search} label="Search" onClick={openSearch} />
      {categories.map((category) => {
        const Icon = categoryIcon(category);
        return (
          <Menu
            key={category}
            label={category}
            trigger={<Icon size={16} />}
            items={routes
              .filter((r) => r.category === category)
              .map((r) => ({
                label: r.name,
                checked: route === r,
                onClick: () => navigate(r.slug),
              }))}
          />
        );
      })}
      <span className="ws-spacer" />
      <Menu
        label="Workspace preferences"
        trigger={<span className="site-avatar">LS</span>}
        items={[
          { label: "Keyboard shortcuts", icon: Keyboard, onClick: shortcuts },
          { label: "Reset current workspace", icon: RotateCcw, disabled: !route, onClick: reset },
        ]}
      />
    </nav>
  );
}
function Palette({ close }: { close: () => void }) {
  const [query, search] = useState("");
  const [index, setIndex] = useState(0);
  const rows = routes.filter((r) => matches(r, query));
  const current = rows[index];
  useEffect(() => {
    document.getElementById("ws-result-" + index)?.scrollIntoView({ block: "nearest" });
  }, [index]);
  function handle(event: React.KeyboardEvent) {
    if (event.key === "Enter" && current) {
      navigate(current.slug);
      close();
    }
    if (!rows.length) return;
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setIndex(event.key === "Home" ? 0 : rows.length - 1);
      return;
    }
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    setIndex((index + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
  }
  return (
    <Modal open onClose={close} title="Command Menu">
      <label className="site-field">
        <Search size={16} />
        <input
          role="combobox"
          aria-label="Find workspace"
          aria-controls="ws-results"
          aria-expanded
          aria-autocomplete="list"
          aria-activedescendant={current ? "ws-result-" + index : undefined}
          placeholder="Search workspaces and categories..."
          value={query}
          onKeyDown={handle}
          onChange={(e) => {
            search(e.target.value);
            setIndex(0);
          }}
        />
      </label>
      <div className="site-results" role="listbox" id="ws-results">
        {rows.map((r, i) => {
          const Icon = categoryIcon(r.category);
          return (
            <a
              key={r.slug}
              id={"ws-result-" + i}
              href={pathFor(r.slug)}
              aria-selected={i === index}
              role="option"
              tabIndex={-1}
            >
              <Icon size={15} />
              {r.name}
              {i === index && <ArrowRight size={14} />}
            </a>
          );
        })}
        {!rows.length && <p>No matching workspace</p>}
      </div>
    </Modal>
  );
}

function Reset({ slug, close }: { slug: string; close: () => void }) {
  function clear() {
    clearWorkspace(slug);
  }
  return (
    <Modal
      title="Reset this workspace?"
      open
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="danger" onClick={clear}>
            Reset workspace
          </Button>
        </>
      }
    >
      {slug.startsWith("knowledge-pages")
        ? "This will remove local changes across all three Knowledge pages views."
        : slug === "team-goals" || slug === "release-timeline"
          ? "This will remove changes to the shared timeline, goals and issues."
          : "This will restore the example and remove your local edits in this workspace."}
    </Modal>
  );
}

class EditorBoundary extends Component<
  { children: ReactNode; reset: () => void },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    if (this.state.error)
      return (
        <section className="site-empty" role="alert">
          <FileX />
          <h2>Couldn’t open this workspace</h2>
          <a href="/workspaces">All workspaces</a>
          <Button onClick={this.props.reset}>Reset local changes</Button>
        </section>
      );
    return this.props.children;
  }
}
function Workspace({ slug, reset }: { slug: string; reset: () => void }) {
  if (!slug) return <Catalog />;
  const Editor = editorFor(slug);
  if (!Editor)
    return (
      <div className="site-empty">
        <FileX />
        <h2>Workspace not found</h2>
        <a href="/workspaces">All workspaces</a>
      </div>
    );
  return (
    <EditorBoundary reset={reset}>
      <Suspense
        fallback={
          <div className="site-empty" role="status">
            <LoaderCircle size={24} />
            Opening workspace…
          </div>
        }
      >
        <Editor slug={slug} />
      </Suspense>
    </EditorBoundary>
  );
}

function App() {
  const [slug, select] = useState(pageSlug);
  const [compact, setCompact] = useState(navBreakpoint.matches);
  const [hidden, hide] = useState(() => readLocal("ws:collapsed", false));
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [overlay, show] = useState("");
  const route = routes.find((r) => r.slug === slug);
  const close = useCallback(() => show(""), []);
  const openSearch = useCallback(() => show("search"), []);
  const reset = useCallback(() => show("reset"), []);
  const toggleNav = useCallback(() => {
    if (compact) {
      show((v) => (v === "nav" ? "" : "nav"));
      return;
    }
    hide(!hidden);
    writeLocal("ws:collapsed", !hidden);
  }, [compact, hidden]);
  const changeTheme = useCallback((mode: Theme) => {
    setTheme(mode);
    localStorage.setItem("ws:theme", mode);
  }, []);
  useEffect(() => {
    const apply = () =>
      document.documentElement.classList.toggle(
        "dark",
        theme === "dark" || (theme === "system" && systemTheme.matches),
      );
    apply();
    systemTheme.addEventListener("change", apply);
    return () => systemTheme.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    document.title = pageTitle(route);
    if (route) persistList("ws:recent", slug);
  }, [slug, route]);
  useEffect(() => {
    function change() {
      select(pageSlug());
      close();
    }
    function resize() {
      setCompact(navBreakpoint.matches);
      show((v) => (v === "nav" ? "" : v));
    }
    function link(e: MouseEvent) {
      const a = (e.target as Element)?.closest("a");
      if (
        !a ||
        a.origin !== location.origin ||
        a.target ||
        !a.pathname.startsWith("/workspaces") ||
        a.hash ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.shiftKey ||
        e.metaKey ||
        e.altKey ||
        e.button !== 0
      )
        return;
      e.preventDefault();
      navigate(a.pathname.split("/")[2] || "");
    }
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "k") {
        e.preventDefault();
        show((v) => (v === "search" ? "" : "search"));
      }
      if (k === "b" && !(e.target as Element)?.closest("input,textarea,[contenteditable=true]")) {
        e.preventDefault();
        toggleNav();
      }
    }
    navBreakpoint.addEventListener("change", resize);
    window.addEventListener("popstate", change);
    window.addEventListener("keydown", key);
    window.addEventListener("click", link);
    return () => {
      navBreakpoint.removeEventListener("change", resize);
      window.removeEventListener("popstate", change);
      window.removeEventListener("keydown", key);
      window.removeEventListener("click", link);
    };
  }, [close, toggleNav]);
  const shell = useMemo(
    () => ({
      route,
      slug,
      theme,
      changeTheme,
      collapsed: compact,
      toggleNav,
      openSearch,
    }),
    [route, slug, theme, changeTheme, compact, toggleNav, openSearch],
  );
  const nav = (
    <Nav
      route={route}
      close={close}
      search={openSearch}
      shortcuts={() => show("keys")}
      toggle={toggleNav}
      reset={reset}
    />
  );
  return (
    <Shell.Provider value={shell}>
      <a className="site-skip" href="#workspace">
        Skip to main content
      </a>
      {!compact && !hidden && <aside className="site-nav">{nav}</aside>}
      {!compact && hidden && (
        <Rail
          toggle={toggleNav}
          openSearch={openSearch}
          route={route}
          shortcuts={() => show("keys")}
          reset={reset}
        />
      )}
      <main id="workspace" tabIndex={-1} data-slug={slug} className="ws-column">
        <Workspace key={slug} slug={slug} reset={reset} />
      </main>
      {overlay === "nav" && (
        <Modal title="Workspaces" open onClose={close}>
          <div className="site-nav">{nav}</div>
        </Modal>
      )}
      {overlay === "search" && <Palette close={close} />}
      {overlay === "keys" && (
        <Modal open onClose={close} title="Keyboard shortcuts">
          {[
            "K  Search workspaces",
            "B  Toggle sidebar",
            "S  Save locally",
            "Z  Undo",
            "Shift Z  Redo",
          ].map((row) => (
            <div className="site-row" key={row}>
              {row.split("  ")[1]}
              <kbd>Ctrl / ⌘ {row.split("  ")[0]}</kbd>
            </div>
          ))}
        </Modal>
      )}
      {overlay === "reset" && <Reset slug={slug} close={close} />}
      <Toast />
    </Shell.Provider>
  );
}
createRoot(mount).render(<App />);
