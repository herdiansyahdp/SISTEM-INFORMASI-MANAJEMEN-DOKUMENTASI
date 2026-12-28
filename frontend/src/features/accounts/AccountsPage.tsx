import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";
import { accountsApi } from "./accounts.api";
import { membersApi } from "../members/members.api";
import { useToast } from "../../app/providers/ToastProvider";
import { PageHeader } from "../../shared/components/PageHeader";
import { LoadingState } from "../../shared/components/LoadingState";
import { ErrorState } from "../../shared/components/ErrorState";
import { EmptyState } from "../../shared/components/EmptyState";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { Pagination } from "../../shared/components/Pagination";
import { Modal } from "../../shared/components/Modal";
import { ConfirmDialog } from "../../shared/components/ConfirmDialog";
import { FormField } from "../../shared/components/FormField";
import { Alert } from "../../shared/components/Alert";
import { getFieldErrors, parseApiError } from "../../shared/api/errors";
import {
  DEFAULT_LIMIT,
  getRoleLabel,
  getUtf8ByteLength,
} from "../../shared/utils/auth";
import {
  getDivisionLabel,
  getMemberStatusMeta,
  parsePositiveInt,
} from "../../shared/utils/domain";
import type { AccountItem } from "../../shared/types/api";

export function AccountsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<AccountItem | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AccountItem | null>(null);

  // State form buat akun
  const [memberId, setMemberId] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string>
  >({});

  // State form reset password
  const [newPassword, setNewPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetFieldErrors, setResetFieldErrors] = useState<
    Record<string, string>
  >({});

  const [toggleError, setToggleError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ["accounts", page, DEFAULT_LIMIT],
    queryFn: () => accountsApi.list(page, DEFAULT_LIMIT),
  });

  const membersQuery = useQuery({
    queryKey: ["members", 1, 100],
    queryFn: () => membersApi.list(1, 100),
    enabled: createOpen,
  });

  const invalidateAccounts = () => {
    queryClient.invalidateQueries({ queryKey: ["accounts"] });
  };

  const createMutation = useMutation({
    mutationFn: accountsApi.create,
    onSuccess: () => {
      invalidateAccounts();
      closeCreateModal();
      showToast("Akun anggota berhasil dibuat. Pengguna wajib mengganti password saat login.");
    },
    onError: (rawError) => {
      const error = parseApiError(rawError);
      setCreateFieldErrors(getFieldErrors(error));
      setCreateError(error.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: { isActive?: boolean; newPassword?: string };
    }) => accountsApi.update(id, payload),
    onSuccess: (updated, variables) => {
      invalidateAccounts();
      if (variables.payload.newPassword !== undefined) {
        closeResetModal();
        showToast(
          `Password akun ${updated.username} direset. Semua sesi lama dicabut.`,
        );
      } else {
        setToggleTarget(null);
        setToggleError(null);
        showToast(
          updated.isActive
            ? `Akun ${updated.username} berhasil diaktifkan.`
            : `Akun ${updated.username} dinonaktifkan. Semua sesi aktif dicabut.`,
        );
      }
    },
    onError: (rawError, variables) => {
      const error = parseApiError(rawError);
      if (variables.payload.newPassword !== undefined) {
        setResetFieldErrors(getFieldErrors(error));
        setResetError(error.message);
      } else {
        setToggleError(error.message);
      }
    },
  });

  const closeCreateModal = () => {
    setCreateOpen(false);
    setMemberId("");
    setUsername("");
    setEmail("");
    setPassword("");
    setCreateError(null);
    setCreateFieldErrors({});
  };

  const closeResetModal = () => {
    setResetTarget(null);
    setNewPassword("");
    setResetError(null);
    setResetFieldErrors({});
  };

  const handleCreateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createMutation.isPending) return;

    setCreateError(null);
    setCreateFieldErrors({});

    const parsedMemberId = parsePositiveInt(memberId);
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    const localErrors: Record<string, string> = {};

    if (!parsedMemberId) {
      localErrors.memberId = "ID Anggota harus berupa bilangan bulat positif.";
    }
    if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
      localErrors.username = "Username harus terdiri dari 3–50 karakter.";
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      localErrors.email = "Format email tidak valid.";
    }
    if (password.length < 8) {
      localErrors.password = "Password awal minimal 8 karakter.";
    } else if (getUtf8ByteLength(password) > 72) {
      localErrors.password = "Password melebihi batas 72 byte UTF-8.";
    }

    if (Object.keys(localErrors).length > 0) {
      setCreateFieldErrors(localErrors);
      return;
    }

    createMutation.mutate({
      memberId: parsedMemberId!,
      username: trimmedUsername,
      email: trimmedEmail,
      password,
    });
  };

  const handleResetSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetTarget || updateMutation.isPending) return;

    setResetError(null);
    setResetFieldErrors({});

    if (newPassword.length < 8) {
      setResetFieldErrors({ newPassword: "Password baru minimal 8 karakter." });
      return;
    }
    if (getUtf8ByteLength(newPassword) > 72) {
      setResetFieldErrors({
        newPassword: "Password baru melebihi batas 72 byte UTF-8.",
      });
      return;
    }

    updateMutation.mutate({
      id: resetTarget.id,
      payload: { newPassword },
    });
  };

  const items = listQuery.data?.items ?? [];
  const pagination = listQuery.data?.pagination;

  return (
    <section>
      <PageHeader
        caption="Manajemen Akses"
        title="Manajemen Akun"
        description="Buat akun anggota, pantau status aktif, dan lakukan reset password akun anggota."
        actions={
          <>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => listQuery.refetch()}
              disabled={listQuery.isFetching}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Buat Akun Anggota</span>
            </button>
          </>
        }
      />

      <Alert variant="info" className="shell-banner">
        Daftar dan pembuatan akun sudah terhubung langsung ke API nyata. Aksi
        aktif/nonaktif dan reset password hanya berlaku untuk akun{" "}
        <strong>ANGGOTA</strong> (akun Administrator tidak dapat diubah melalui
        halaman ini).
      </Alert>

      <div className="card table-card">
        <div className="table-toolbar">
          <h2 className="section-title">Daftar Akun Pengguna</h2>
          {pagination && (
            <span className="badge badge-cream">{pagination.total} akun</span>
          )}
        </div>

        {listQuery.isPending && <LoadingState message="Memuat daftar akun..." />}

        {listQuery.isError && (
          <ErrorState
            message={parseApiError(listQuery.error).message}
            onRetry={() => listQuery.refetch()}
          />
        )}

        {listQuery.data && items.length === 0 && (
          <EmptyState
            title="Belum ada akun terdaftar"
            description="Buat akun baru agar anggota tim dapat login ke SIMDOK."
            action={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setCreateOpen(true)}
              >
                <Plus size={15} aria-hidden="true" />
                <span>Buat Akun Anggota</span>
              </button>
            }
          />
        )}

        {listQuery.data && items.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Akun</th>
                    <th>Role</th>
                    <th>Anggota Terhubung</th>
                    <th>Status Akun</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((account) => {
                    const isMemberRole = account.role === "ANGGOTA";
                    const memberStatus = account.member?.status
                      ? getMemberStatusMeta(account.member.status)
                      : null;

                    return (
                      <tr key={account.id}>
                        <td>
                          <span className="cell-primary">{account.username}</span>
                          <span className="cell-secondary">{account.email}</span>
                        </td>
                        <td>
                          <StatusBadge
                            variant={account.role === "ADMIN" ? "gold" : "cream"}
                            icon={<ShieldCheck size={12} aria-hidden="true" />}
                          >
                            {getRoleLabel(account.role)}
                          </StatusBadge>
                        </td>
                        <td>
                          {account.member ? (
                            <div>
                              <span className="cell-primary">
                                {account.member.fullName}
                              </span>
                              <span className="cell-secondary">
                                #{account.member.id} ·{" "}
                                {getDivisionLabel(account.member.division)}
                              </span>
                              {memberStatus && (
                                <div style={{ marginTop: 4 }}>
                                  <StatusBadge variant={memberStatus.variant}>
                                    {memberStatus.label}
                                  </StatusBadge>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="meta-text">Tidak terhubung</span>
                          )}
                        </td>
                        <td>
                          <StatusBadge
                            variant={account.isActive ? "success" : "neutral"}
                            icon={
                              account.isActive ? (
                                <CheckCircle2 size={12} aria-hidden="true" />
                              ) : (
                                <UserX size={12} aria-hidden="true" />
                              )
                            }
                          >
                            {account.isActive ? "Aktif" : "Nonaktif"}
                          </StatusBadge>
                        </td>
                        <td>
                          {isMemberRole ? (
                            <div className="row-actions">
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => setResetTarget(account)}
                              >
                                <KeyRound size={14} aria-hidden="true" />
                                <span>Reset Password</span>
                              </button>

                              <button
                                type="button"
                                className={
                                  account.isActive
                                    ? "btn btn-danger-outline btn-sm"
                                    : "btn btn-secondary btn-sm"
                                }
                                onClick={() => {
                                  setToggleError(null);
                                  setToggleTarget(account);
                                }}
                              >
                                {account.isActive ? (
                                  <>
                                    <UserX size={14} aria-hidden="true" />
                                    <span>Nonaktifkan</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck size={14} aria-hidden="true" />
                                    <span>Aktifkan</span>
                                  </>
                                )}
                              </button>
                            </div>
                          ) : (
                            <StatusBadge
                              variant="neutral"
                              icon={<Lock size={12} aria-hidden="true" />}
                            >
                              Dilindungi
                            </StatusBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination && (
              <Pagination
                pagination={pagination}
                onPageChange={setPage}
                isFetching={listQuery.isFetching}
              />
            )}
          </>
        )}
      </div>

      {/* Modal Buat Akun Anggota */}
      <Modal
        open={createOpen}
        title="Buat Akun Anggota"
        description="Akun baru akan dibuat dengan role ANGGOTA dan wajib mengganti password saat pertama login."
        onClose={createMutation.isPending ? () => {} : closeCreateModal}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeCreateModal}
              disabled={createMutation.isPending}
            >
              Batal
            </button>
            <button
              type="submit"
              form="create-account-form"
              className="btn btn-primary"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? "Menyimpan..." : "Simpan Akun"}
            </button>
          </>
        }
      >
        <form
          id="create-account-form"
          onSubmit={handleCreateSubmit}
          className="form-stack"
          noValidate
        >
          {createError && (
            <Alert variant="danger" title="Gagal membuat akun">
              {createError}
            </Alert>
          )}

          {membersQuery.data ? (
            <div className="form-field">
              <label htmlFor="account-member-id" className="form-label">
                Anggota
                <span className="form-required" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                id="account-member-id"
                className={[
                  "form-select",
                  createFieldErrors.memberId ? "has-error" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                value={memberId}
                onChange={(event) => setMemberId(event.target.value)}
                required
                disabled={createMutation.isPending}
              >
                <option value="">— Pilih anggota —</option>
                {membersQuery.data.items.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName} — {getDivisionLabel(member.division)} (#
                    {member.id})
                  </option>
                ))}
              </select>
              {createFieldErrors.memberId && (
                <span className="form-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{createFieldErrors.memberId}</span>
                </span>
              )}
            </div>
          ) : (
            <FormField
              id="account-member-id"
              label="ID Anggota"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="Contoh: 1"
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
              error={createFieldErrors.memberId}
              hint={
                membersQuery.isError
                  ? "Daftar anggota gagal dimuat; masukkan ID anggota secara manual."
                  : "Memuat daftar anggota..."
              }
              required
              disabled={createMutation.isPending}
            />
          )}

          <FormField
            id="account-username"
            label="Username"
            placeholder="Contoh: budi.santoso"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            error={createFieldErrors.username}
            hint="3–50 karakter, harus unik."
            required
            disabled={createMutation.isPending}
          />

          <FormField
            id="account-email"
            type="email"
            label="Email"
            placeholder="Contoh: budi@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={createFieldErrors.email}
            required
            disabled={createMutation.isPending}
          />

          <FormField
            id="account-password"
            type="password"
            label="Password Awal"
            placeholder="Minimal 8 karakter"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={createFieldErrors.password}
            hint="Pengguna akan diminta mengganti password ini saat login pertama."
            enablePasswordToggle
            required
            disabled={createMutation.isPending}
          />
        </form>
      </Modal>

      {/* Modal Reset Password */}
      <Modal
        open={resetTarget !== null}
        title="Reset Password Anggota"
        description={
          resetTarget
            ? `Mengatur ulang password untuk akun ${resetTarget.username}. Semua sesi aktif akun ini akan dicabut.`
            : undefined
        }
        size="sm"
        onClose={updateMutation.isPending ? () => {} : closeResetModal}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeResetModal}
              disabled={updateMutation.isPending}
            >
              Batal
            </button>
            <button
              type="submit"
              form="reset-password-form"
              className="btn btn-primary"
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "Menyimpan..." : "Reset Password"}
            </button>
          </>
        }
      >
        <form
          id="reset-password-form"
          onSubmit={handleResetSubmit}
          className="form-stack"
          noValidate
        >
          {resetError && (
            <Alert variant="danger" title="Gagal mereset password">
              {resetError}
            </Alert>
          )}

          <FormField
            id="reset-new-password"
            type="password"
            label="Password Baru"
            placeholder="Minimal 8 karakter"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            error={resetFieldErrors.newPassword}
            hint="Anggota wajib mengganti password lagi saat login berikutnya."
            enablePasswordToggle
            required
            disabled={updateMutation.isPending}
          />
        </form>
      </Modal>

      {/* Dialog Konfirmasi Aktif/Nonaktif */}
      <ConfirmDialog
        open={toggleTarget !== null}
        title={
          toggleTarget?.isActive ? "Nonaktifkan Akun?" : "Aktifkan Kembali Akun?"
        }
        variant={toggleTarget?.isActive ? "danger" : "primary"}
        confirmLabel={toggleTarget?.isActive ? "Nonaktifkan" : "Aktifkan"}
        isPending={updateMutation.isPending}
        onCancel={() => {
          setToggleTarget(null);
          setToggleError(null);
        }}
        onConfirm={() => {
          if (!toggleTarget) return;
          setToggleError(null);
          updateMutation.mutate({
            id: toggleTarget.id,
            payload: { isActive: !toggleTarget.isActive },
          });
        }}
        description={
          <div className="form-stack" style={{ gap: 12 }}>
            {toggleError && (
              <Alert variant="danger" title="Gagal memperbarui akun">
                {toggleError}
              </Alert>
            )}
            <p>
              {toggleTarget?.isActive ? (
                <>
                  Akun <strong>{toggleTarget.username}</strong> tidak akan bisa
                  login dan seluruh sesi aktifnya langsung dicabut.
                </>
              ) : (
                <>
                  Akun <strong>{toggleTarget?.username}</strong> akan diaktifkan
                  kembali agar anggota dapat login.
                </>
              )}
            </p>
          </div>
        }
      />
    </section>
  );
}
