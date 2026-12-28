import { createBrowserRouter } from "react-router";
import { RequireAuth } from "./guards/RequireAuth";
import { RequirePasswordChange } from "./guards/RequirePasswordChange";
import { RequireRole } from "./guards/RequireRole";
import { AdminLayout } from "./layouts/AdminLayout";
import { MemberLayout } from "./layouts/MemberLayout";
import { RoleLayout } from "./layouts/RoleLayout";
import { LoginPage } from "../features/auth/LoginPage";
import { ChangePasswordPage } from "../features/auth/ChangePasswordPage";
import { ProfilePage } from "../features/auth/ProfilePage";
import { AdminDashboardPage } from "../features/dashboard/AdminDashboardPage";
import { MemberDashboardPage } from "../features/dashboard/MemberDashboardPage";
import { AccountsPage } from "../features/accounts/AccountsPage";
import { AssignmentsPage } from "../features/assignments/AssignmentsPage";
import { MembersPage } from "../features/members/MembersPage";
import { EventsPage } from "../features/events/EventsPage";
import { EventDetailPage } from "../features/events/EventDetailPage";
import { EquipmentPage } from "../features/equipment/EquipmentPage";
import { ForbiddenPage } from "../shared/components/ForbiddenPage";
import { NotFoundPage } from "../shared/components/NotFoundPage";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: <LoginPage />,
  },
  {
    path: "/403",
    element: <ForbiddenPage />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequirePasswordChange />,
        children: [
          // Route bersama untuk ADMIN & ANGGOTA (tetap bisa diakses saat mustChangePassword=true)
          {
            element: <RoleLayout />,
            children: [
              {
                path: "/change-password",
                element: <ChangePasswordPage />,
              },
              {
                path: "/profile",
                element: <ProfilePage />,
              },
            ],
          },

          // Route khusus ADMIN
          {
            element: <RequireRole allowedRoles={["ADMIN"]} />,
            children: [
              {
                path: "/admin",
                element: <AdminLayout />,
                children: [
                  {
                    index: true,
                    element: <AdminDashboardPage />,
                  },
                  {
                    path: "events",
                    element: <EventsPage />,
                  },
                  {
                    path: "events/:id",
                    element: <EventDetailPage />,
                  },
                  {
                    path: "members",
                    element: <MembersPage />,
                  },
                  {
                    path: "accounts",
                    element: <AccountsPage />,
                  },
                  {
                    path: "assignments",
                    element: <AssignmentsPage />,
                  },
                  {
                    path: "equipment",
                    element: <EquipmentPage />,
                  },
                ],
              },
            ],
          },

          // Route khusus ANGGOTA
          {
            element: <RequireRole allowedRoles={["ANGGOTA"]} />,
            children: [
              {
                path: "/",
                element: <MemberLayout />,
                children: [
                  {
                    index: true,
                    element: <MemberDashboardPage mode="dashboard" />,
                  },
                  {
                    path: "tasks",
                    element: <MemberDashboardPage mode="tasks" />,
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <NotFoundPage />,
  },
]);
