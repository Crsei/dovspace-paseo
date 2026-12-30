import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  Monitor,
  Moon,
  PanelLeft,
  Redo2,
  Save,
  Sun,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { Shell, type Theme } from "./shell";
export { notify, download, useHistory } from "./history";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "outline" | "primary" | "ghost" | "danger";
}
export function Button({ variant = "outline", className = "", ...rest }: ButtonProps) {
  return <button type="button" className={`ws-button ws-${variant} ${className}`} {...rest} />;
}
interface ToolProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  active?: boolean;
}
export function Tool({ icon: Icon, label, active, className = "", ...rest }: ToolProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`ws-tool ${className}`}
      {...rest}
    >
      <Icon size={15} />
    </button>
  );
}
interface MenuEntry {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  checked?: boolean;
  shortcut?: string;
  separator?: boolean;
}
function menuKey(caption: string, index: number) {
  return caption + "-" + index;
}
interface MenuProps {
  trigger: ReactNode;
  label?: string;
  items: MenuEntry[];
}
export function Menu({ trigger, label, items }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [pos, move] = useState({ left: 0, top: 0 });
  const anchor = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const last = useRef(false);
  const typeahead = useRef({ text: "", last: 0 });
  useLayoutEffect(() => {
    if (!open || !box.current || !anchor.current) return;
    const at = anchor.current.getBoundingClientRect();
    const { width, height } = box.current.getBoundingClientRect();
    const top =
      at.bottom + height + 12 < innerHeight ? at.bottom + 4 : Math.max(6, at.top - height - 4);
    move({ left: Math.max(6, Math.min(at.left, innerWidth - width - 6)), top });
    const choices = box.current.querySelectorAll<HTMLButtonElement>("button:enabled");
    const first = choices[last.current ? choices.length - 1 : 0];
    first?.focus({ preventScroll: true });
    if (last.current) box.current.scrollTop = box.current.scrollHeight;
    last.current = false;
    typeahead.current = { text: "", last: 0 };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (
        !anchor.current?.contains(event.target as Node) &&
        !box.current?.contains(event.target as Node)
      )
        setOpen(false);
    }
    function close() {
      setOpen(false);
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  function finish() {
    setOpen(false);
    anchor.current?.focus({ preventScroll: true });
  }
  function nav(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      finish();
      return;
    }
    const children = Array.from(
      box.current?.querySelectorAll<HTMLButtonElement>("button:enabled") ?? [],
    );
    if (!children.length) return;
    const i = children.indexOf(document.activeElement as HTMLButtonElement);
    const actions: Record<string, number> = {
      ArrowDown: (i + 1) % children.length,
      ArrowUp: (i - 1 + children.length) % children.length,
      Home: 0,
      End: children.length - 1,
    };
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && anchor.current) {
      const bar = anchor.current.closest(".ws-toolbar, .ws-header-sub");
      if (bar) {
        const anchors = Array.from(bar.querySelectorAll<HTMLButtonElement>(".ws-menu-trigger"));
        const delta = e.key === "ArrowLeft" ? -1 : 1;
        const next =
          anchors[(anchors.indexOf(anchor.current) + delta + anchors.length) % anchors.length];
        if (next && next !== anchor.current) {
          e.preventDefault();
          e.stopPropagation();
          finish();
          next.click();
          return;
        }
      }
    }
    if (e.key.length === 1 && e.key !== " " && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const previous = typeahead.current;
      const now = performance.now();
      const key = e.key.toLowerCase();
      const text = (now - previous.last > 650 || previous.text === key ? "" : previous.text) + key;
      typeahead.current = { text, last: now };
      const options =
        text.length > 1 ? children : [...children.slice(i + 1), ...children.slice(0, i + 1)];
      const hit = options.find((child) => child.textContent?.trim().toLowerCase().startsWith(text));
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        hit.focus();
      }
    }
    if (e.key in actions) {
      e.preventDefault();
      children[actions[e.key]].focus();
    }
  }
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="ws-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            last.current = e.key === "ArrowUp";
            e.preventDefault();
            setOpen(true);
          }
        }}
        onClick={() => setOpen(!open)}
      >
        {trigger}
      </button>
      {open &&
        createPortal(
          <div
            ref={box}
            role="menu"
            aria-label={label}
            className="ws-menu"
            style={pos}
            onKeyDown={nav}
          >
            {items.map(
              (
                { label: caption, icon: Icon, disabled, onClick, checked, shortcut, separator },
                itemIndex,
              ) => (
                <button
                  key={menuKey(caption, itemIndex)}
                  className={separator ? "ws-separated" : undefined}
                  role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
                  aria-checked={checked}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    finish();
                    onClick();
                  }}
                >
                  {Icon && <Icon size={15} />}
                  {caption}
                  {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
                  {checked && <Check size={15} className="ws-check" />}
                </button>
              ),
            )}
          </div>,
          anchor.current?.closest("[role=dialog]") || document.body,
        )}
    </>
  );
}

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}
export function Modal({ title, children, open, onClose, footer }: ModalProps) {
  const returnTo = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(show) => {
        if (!show) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="ws-backdrop" />
        <Dialog.Content
          className="ws-dialog"
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            returnTo.current = document.activeElement as HTMLElement;
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            returnTo.current?.focus();
          }}
        >
          <div className="ws-dialog-top">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="ws-tool" aria-label="Close">
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="ws-dialog-body">{children}</div>
          {footer && <div className="ws-dialog-actions">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface HeaderProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  undo?: () => void;
  redo?: () => void;
  dirty?: boolean;
  onSave?: () => void;
  saveLabel?: string;
  actions?: ReactNode;
  hideHistory?: boolean;
}

const titles: Record<string, string> = {
  "document-editing": "Shadcnblocks Docs",
  presentation: "Introducing Shadcnblocks",
  spreadsheet: "Shadcnblocks Sheets",
  "image-editor": "Image workspace",
  "photo-development": "Photos",
  "website-editing": "Sites",
  "editorial-layout": "Editorial",
  "video-editing": "Shadcnblocks Video",
  "short-form": "Short form",
  review: "Review",
  "vector-animation": "Animate",
  "game-scene": "Game scene",
};
const themes = { light: Sun, dark: Moon, system: Monitor };

export function Header({
  title,
  subtitle,
  icon: Icon,
  undo,
  redo,
  dirty,
  onSave,
  saveLabel = "Save workspace",
  actions,
  hideHistory = false,
}: HeaderProps) {
  const { theme, changeTheme, route, collapsed, toggleNav, slug } = useContext(Shell);
  const ThemeIcon = themes[theme];
  return (
    <header className="ws-header">
      <div className="ws-header-start">
        {collapsed && <Tool icon={PanelLeft} label="Toggle Sidebar" onClick={toggleNav} />}
        {Icon && <Icon size={16} className="ws-title-icon" />}
        <div className="ws-header-name">{title ?? titles[slug] ?? route?.name ?? "Workspaces"}</div>
        {subtitle && <div className="ws-header-sub">{subtitle}</div>}
      </div>
      <div className="ws-header-actions">
        {dirty !== undefined && (
          <span className="ws-save-state">{dirty ? "Unsaved" : "Saved"}</span>
        )}
        {!hideHistory && (
          <div className="ws-history">
            <Tool label="Undo" icon={Undo2} onClick={undo} disabled={!undo} />
            <Tool label="Redo" icon={Redo2} onClick={redo} disabled={!redo} />
          </div>
        )}
        {actions}
        {onSave && (
          <Button variant="primary" className="ws-save" onClick={onSave} aria-label={saveLabel}>
            {saveLabel.startsWith("Save") && <Save size={16} />}
            <span>{saveLabel}</span>
          </Button>
        )}
      </div>
      <Menu
        trigger={<ThemeIcon size={15} />}
        label="Toggle theme"
        items={(Object.keys(themes) as Theme[]).map((mode) => ({
          icon: themes[mode],
          label: mode[0].toUpperCase() + mode.slice(1),
          checked: mode === theme,
          onClick: () => changeTheme(mode),
        }))}
      />
    </header>
  );
}

export function Toast() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function display(event: Event) {
      clearTimeout(timer);
      setMessage((event as CustomEvent<string>).detail);
      timer = setTimeout(() => setMessage(""), 2600);
    }
    window.addEventListener("ws:toast", display);
    return () => {
      window.removeEventListener("ws:toast", display);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="ws-toast" role="status" aria-live="polite">
      {message}
    </div>
  );
}
