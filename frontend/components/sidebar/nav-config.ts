import {
  Bookmark,
  CircleHelp,
  FolderKanban,
  Globe,
  ImagePlus,
  Images,
  LayoutDashboard,
  Lightbulb,
  MessageSquare,
  Palette,
  PenLine,
  Plus,
  Settings,
  Trash2,
  type LucideIcon,
} from "lucide-react";

export type SidebarNavItem = {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  match: (pathname: string) => boolean;
  emphasis?: "primary";
};

export type SidebarNavSection = {
  id: string;
  label: string;
  items: SidebarNavItem[];
};

export const SIDEBAR_SECTIONS: SidebarNavSection[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "Workspace overview, stats and recent ads",
        match: (pathname) => pathname === "/dashboard",
      },
      {
        id: "create",
        label: "Create New Ad",
        href: "/create",
        icon: Plus,
        description: "Add a business and start a new advertisement",
        emphasis: "primary",
        match: (pathname) =>
          pathname === "/create" || /^\/projects\/[^/]+\/generate$/.test(pathname),
      },
      {
        id: "projects",
        label: "My Projects",
        href: "/projects",
        icon: FolderKanban,
        description: "Business profiles, plans and project ads",
        match: (pathname) =>
          pathname === "/projects" || /^\/projects\/[^/]+\/?$/.test(pathname),
      },
      {
        id: "advertisements",
        label: "My Advertisements",
        href: "/advertisements",
        icon: Images,
        description: "Every ad across all of your projects",
        match: (pathname) =>
          pathname === "/advertisements" ||
          /^\/projects\/[^/]+\/results$/.test(pathname) ||
          /^\/ads\/[^/]+\/edit$/.test(pathname),
      },
      {
        id: "brand-kit",
        label: "Brand Kit",
        href: "/brand-kit",
        icon: Palette,
        description: "Logos, colors, fonts and business details",
        match: (pathname) => pathname === "/brand-kit",
      },
    ],
  },
  {
    id: "ai-studio",
    label: "AI Studio",
    items: [
      {
        id: "website-analyzer",
        label: "Website Analyzer",
        href: "/studio/website-analyzer",
        icon: Globe,
        description: "Turn a website into a business profile",
        match: (pathname) => pathname === "/studio/website-analyzer",
      },
      {
        id: "copywriter",
        label: "AI Ad Copywriter",
        href: "/studio/copywriter",
        icon: PenLine,
        description: "Headlines, descriptions, captions and calls to action",
        match: (pathname) => pathname === "/studio/copywriter",
      },
      {
        id: "image-generator",
        label: "Image Generator",
        href: "/studio/image-generator",
        icon: ImagePlus,
        description: "Visuals, backgrounds and finished ad designs",
        match: (pathname) => pathname === "/studio/image-generator",
      },
      {
        id: "strategy",
        label: "Marketing Strategy",
        href: "/studio/marketing-strategy",
        icon: Lightbulb,
        description: "Your positioning, audience and ad plan",
        match: (pathname) => pathname === "/studio/marketing-strategy",
      },
    ],
  },
  {
    id: "library",
    label: "Library",
    items: [
      {
        id: "favorites",
        label: "Favorites",
        href: "/favorites",
        icon: Bookmark,
        description: "Saved ads and favorited projects",
        match: (pathname) => pathname === "/favorites",
      },
      {
        id: "trash",
        label: "Trash",
        href: "/trash",
        icon: Trash2,
        description: "Restore or permanently delete removed items",
        match: (pathname) => pathname === "/trash",
      },
    ],
  },
];

export const SIDEBAR_BOTTOM_ITEMS: SidebarNavItem[] = [
  {
    id: "settings",
    label: "Settings",
    href: "/settings",
    icon: Settings,
    description: "Account, workspace and sidebar preferences",
    match: (pathname) => pathname === "/settings",
  },
  {
    id: "help",
    label: "Help & Support",
    href: "/help",
    icon: CircleHelp,
    description: "Guides, answers and troubleshooting",
    match: (pathname) => pathname === "/help",
  },
  {
    id: "feedback",
    label: "Feedback",
    href: "/feedback",
    icon: MessageSquare,
    description: "Share an idea, a bug or a kind word",
    match: (pathname) => pathname === "/feedback",
  },
];
