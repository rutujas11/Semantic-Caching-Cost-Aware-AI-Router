import { LayoutDashboard, MessageSquareCode, Database, GitBranch, BarChart3, History, Settings2 } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/playground", label: "AI Playground", icon: MessageSquareCode },
  { href: "/dashboard/cache", label: "Semantic Cache", icon: Database },
  { href: "/dashboard/router", label: "Model Router", icon: GitBranch },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/history", label: "Request History", icon: History },
  { href: "/dashboard/settings", label: "Settings", icon: Settings2 },
] as const;
