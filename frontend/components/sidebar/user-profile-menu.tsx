"use client";

import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  LogOut,
  Settings2,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

import { useAccount } from "@/components/account/account-context";
import { SidebarTooltip } from "@/components/sidebar/sidebar-tooltip";
import { cn, initialsFromName } from "@/lib/utils";

const MENU_ID = "profile-menu";

function MenuLink({
  href,
  icon: Icon,
  children,
  onSelect,
}: {
  href: string;
  icon: LucideIcon;
  children: string;
  onSelect: () => void;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      tabIndex={-1}
      onClick={onSelect}
      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-semibold text-slate-700 outline-none transition hover:bg-brand-50 hover:text-brand-700 focus-visible:bg-brand-50 focus-visible:text-brand-700"
    >
      <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      {children}
    </Link>
  );
}

export function UserProfileMenu({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { account, loading } = useAccount();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const displayName = account?.display_name?.trim() || "Workspace Owner";
  const planName = account?.plan.name || "Free Plan";
  const email = account?.email || "";
  const initials = initialsFromName(displayName);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const toggleMenu = useCallback(() => {
    setOpen((current) => !current);
  }, []);

  useEffect(() => {
    if (!open) return;

    const positionMenu = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      if (collapsed) {
        const width = 264;
        const left = Math.min(rect.right + 12, Math.max(12, window.innerWidth - width - 12));
        setMenuStyle({
          left,
          bottom: Math.max(12, window.innerHeight - rect.bottom),
          width,
        });
      } else {
        setMenuStyle({
          left: rect.left,
          width: rect.width,
          bottom: Math.max(12, window.innerHeight - rect.top + 8),
        });
      }
    };

    positionMenu();
    const frame = window.requestAnimationFrame(positionMenu);

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };

    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, collapsed, closeMenu]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const first = menuRef.current?.querySelector<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])',
      );
      (first || menuRef.current)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not([aria-disabled="true"])',
      ) ?? [],
    );
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    if (!items.length) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const avatar = (
    <span
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 via-sky-500 to-cyan-400 font-extrabold tracking-wide text-white shadow-[0_8px_18px_-8px_rgba(56,189,248,0.8)] ring-2 ring-white/10",
        collapsed ? "h-9 w-9 text-[11px]" : "h-9 w-9 text-[11px]",
      )}
      aria-hidden="true"
    >
      {initials}
    </span>
  );

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      onClick={toggleMenu}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? MENU_ID : undefined}
      aria-label={`${displayName}, ${planName}. Open account menu`}
      title={collapsed ? `${displayName} · ${planName}` : undefined}
      className={cn(
        "group rounded-xl text-left transition-all duration-200 focus-visible:outline-sky-300",
        collapsed
          ? "mx-auto flex h-10 w-10 items-center justify-center hover:bg-white/[0.06]"
          : "flex w-full items-center gap-2.5 border border-transparent p-2 hover:border-white/[0.08] hover:bg-white/[0.055]",
        open && "border-white/10 bg-white/[0.06]",
      )}
    >
      {avatar}
      {!collapsed ? (
        <>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block truncate text-[13px] font-semibold leading-tight text-white",
                loading && !account && "text-slate-300",
              )}
            >
              {displayName}
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Sparkles className="h-2.5 w-2.5 text-sky-400" aria-hidden="true" />
              <span className="truncate">{planName}</span>
            </span>
          </span>
          {open ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:text-slate-300" aria-hidden="true" />
          )}
        </>
      ) : null}
    </button>
  );

  return (
    <>
      {collapsed ? (
        <SidebarTooltip
          label={displayName}
          description={`${planName} · Open account menu`}
          disabled={open}
          className="mx-auto w-fit"
        >
          {trigger}
        </SidebarTooltip>
      ) : (
        trigger
      )}

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={MENU_ID}
              role="menu"
              aria-label="Account menu"
              tabIndex={-1}
              onKeyDown={handleMenuKeyDown}
              style={menuStyle}
              className="fixed z-[180] max-h-[calc(100vh-24px)] animate-fade-up overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-[0_24px_60px_-18px_rgba(2,6,23,0.45)] outline-none"
            >
              <div className="border-b border-slate-100 px-2.5 pb-3 pt-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 via-sky-500 to-cyan-400 text-[11px] font-extrabold tracking-wide text-white">
                    {initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-slate-900">{displayName}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {email || "Local workspace · no email added"}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-brand-700">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {planName}
                  </span>
                  <span className="text-[10px] font-medium text-slate-400">Local account</span>
                </div>
              </div>

              <div className="py-1.5">
                <MenuLink
                  href="/settings"
                  icon={UserRound}
                  onSelect={() => {
                    closeMenu();
                    onNavigate?.();
                  }}
                >
                  My Account
                </MenuLink>
                <MenuLink
                  href="/settings#account"
                  icon={Settings2}
                  onSelect={() => {
                    closeMenu();
                    onNavigate?.();
                  }}
                >
                  Account Settings
                </MenuLink>
                <MenuLink
                  href="/settings#billing"
                  icon={CreditCard}
                  onSelect={() => {
                    closeMenu();
                    onNavigate?.();
                  }}
                >
                  Billing &amp; Subscription
                </MenuLink>
              </div>

              <div className="border-t border-slate-100 pt-1.5">
                <div
                  role="menuitem"
                  aria-disabled="true"
                  aria-label="Sign Out — not available in this local workspace"
                  title="This local workspace doesn't use sign-in, so there's no session to sign out of."
                  className="flex cursor-not-allowed items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium text-slate-400"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Sign Out</span>
                  <span className="ml-auto text-[10px] font-medium text-slate-400">Local mode</span>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
