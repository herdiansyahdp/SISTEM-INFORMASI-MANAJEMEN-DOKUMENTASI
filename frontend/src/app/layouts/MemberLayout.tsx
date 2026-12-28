import {
  ClipboardList,
  LayoutDashboard,
  UserCircle2,
} from "lucide-react";
import { AppShell, type NavItem } from "./AppShell";

const memberNavItems: NavItem[] = [
  {
    to: "/",
    label: "Dashboard",
    icon: <LayoutDashboard size={18} />,
    end: true,
  },
  {
    to: "/tasks",
    label: "Jadwal Saya",
    icon: <ClipboardList size={18} />,
  },
  {
    to: "/profile",
    label: "Profil",
    icon: <UserCircle2 size={18} />,
  },
];

export function MemberLayout() {
  return (
    <AppShell
      workspaceTitle="Workspace Anggota"
      sectionLabel="Menu Anggota"
      homeTo="/"
      navItems={memberNavItems}
    />
  );
}
