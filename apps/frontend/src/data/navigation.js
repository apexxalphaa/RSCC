import {
  LayoutDashboard,
  Users,
  UserCog,
  ClipboardCheck,
  Trophy,
  Activity,
  Wallet,
  Package,
  Bell,
  CalendarDays,
  BarChart3,
  Settings,
  Globe2,
} from "lucide-react";

const navigation = [

  {
    title: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
  },

  {
    title: "Players",
    path: "/players",
    icon: Users,
  },

  {
    title: "Coaches",
    path: "/coaches",
    icon: UserCog,
  },

  {
    title: "Attendance",
    path: "/attendance",
    icon: ClipboardCheck,
  },

  {
    title: "Scoring",
    path: "/matches",
    icon: Activity,
  },

  {
    title: "Tournament",
    path: "/tournament",
    icon: Trophy,
  },

  {
    title: "Fees",
    path: "/fees",
    icon: Wallet,
  },

  {
    title: "Equipment",
    path: "/equipment",
    icon: Package,
  },

  {
    title: "Notice Board",
    path: "/notice-board",
    icon: Bell,
  },

  {
    title: "Calendar",
    path: "/calendar",
    icon: CalendarDays,
  },

  {
    title: "Statistics",
    path: "/statistics",
    icon: BarChart3,
  },

  {
    title: "Website Content",
    path: "/site-content",
    icon: Globe2,
    roles: ["admin", "coach"],
  },

  {
    title: "Settings",
    path: "/settings",
    icon: Settings,
  },

];

export default navigation;
