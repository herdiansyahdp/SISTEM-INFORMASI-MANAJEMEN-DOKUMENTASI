import {
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  Package,
  ShieldCheck,
  UserCircle2,
  Users,
} from "lucide-react";
import { AppShell, type NavItem } from "./AppShell";

const adminNavItems: NavItem[] = [
  {
    to: "/admin",
    label: "Dashboard",
    icon: <LayoutDashboard size={18} />,
    end: true,
  },
  {
    to: "/admin/events",
    label: "Kegiatan",
    icon: <CalendarDays size={18} />,
  },
  {
    to: "/admin/members",
    label: "Anggota",
    icon: <Users size={18} />,
  },
  {
    to: "/admin/accounts",
    label: "Akun",
    icon: <ShieldCheck size={18} />,
  },
  {
    to: "/admin/assignments",
    label: "Penugasan",
    icon: <ClipboardList size={18} />,
  },
  {
    to: "/admin/equipment",
    label: "Peralatan",
    icon: <Package size={18} />,
  },
  {
    to: "/profile",
    label: "Profil",
    icon: <UserCircle2 size={18} />,
  },
];

export function AdminLayout() {
  return (
    <AppShell
      workspaceTitle="Panel Administrator"
      sectionLabel="Menu Admin"
      homeTo="/admin"
      navItems={adminNavItems}
    />
  );
}
