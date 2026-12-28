import {
  ClipboardList,
  Home,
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
    label: "Tugas Saya",
    icon: <ClipboardList size={18} />,
  },
  {
    to: "/profile",
    label: "Profil",
    icon: <UserCircle2 size={18} />,
  },
];

// Bottom nav mobile sesuai spesifikasi TUGAS 6 §4.1 (Beranda, Jadwal, Profil)
const memberBottomNavItems: NavItem[] = [
  {
    to: "/",
    label: "Beranda",
    icon: <Home size={20} />,
    end: true,
  },
  {
    to: "/tasks",
    label: "Jadwal",
    icon: <ClipboardList size={20} />,
  },
  {
    to: "/profile",
    label: "Profil",
    icon: <UserCircle2 size={20} />,
  },
];

export function MemberLayout() {
  return (
    <AppShell
      workspaceTitle="Workspace Anggota"
      sectionLabel="Menu Anggota"
      homeTo="/"
      navItems={memberNavItems}
      mobileBottomNav={memberBottomNavItems}
    />
  );
}
