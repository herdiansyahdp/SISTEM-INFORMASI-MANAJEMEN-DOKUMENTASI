import { useAuth } from "../providers/AuthProvider";
import { AdminLayout } from "./AdminLayout";
import { MemberLayout } from "./MemberLayout";

export function RoleLayout() {
  const { user } = useAuth();
  return user?.role === "ADMIN" ? <AdminLayout /> : <MemberLayout />;
}
