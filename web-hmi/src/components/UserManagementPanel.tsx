import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, RefreshCw, Shield, Trash2, UserPlus, Users } from "lucide-react";
import type { UserAccount, UserRole } from "../types";
import { ROLE_META } from "../types";

interface UserManagementPanelProps {
  enabled: boolean;
  isLive: boolean;
  currentUsername?: string | null;
  onFetchUsers: () => Promise<UserAccount[]>;
  onCreateUser: (payload: { username: string; name: string; password: string; role: UserRole }) => Promise<UserAccount>;
  onUpdateUser: (userId: string, payload: { role?: UserRole; password?: string }) => Promise<UserAccount>;
  onDeleteUser: (userId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export default function UserManagementPanel({
  enabled,
  isLive,
  currentUsername,
  onFetchUsers,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onNotify,
}: UserManagementPanelProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("user");
  const [creating, setCreating] = useState(false);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");

  const loadUsers = useCallback(async () => {
    if (!enabled || !isLive) return;
    setLoading(true);
    setError("");
    try {
      const list = await onFetchUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được danh sách tài khoản.");
    } finally {
      setLoading(false);
    }
  }, [enabled, isLive, onFetchUsers]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  if (!enabled || !isLive) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-purple-700" />
          <h2 className="text-sm font-bold text-slate-900">Phân quyền tài khoản (Admin / User / Guest)</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-1">
          {(["admin", "user", "guest"] as UserRole[]).map((r) => (
            <div key={r} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold ${ROLE_META[r].badgeCls}`}>
                {ROLE_META[r].label}
              </span>
              <p className="text-slate-600 leading-relaxed">{ROLE_META[r].description}</p>
            </div>
          ))}
        </div>
        {!isLive && (
          <p className="text-[11px] text-slate-500 pt-1">
            Chuyển sang chế độ <strong>Live (Backend MQTT)</strong> và đăng nhập bằng tài khoản <strong>Admin</strong> để tạo, đổi bậc hoặc xóa tài khoản.
          </p>
        )}
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCreating(true);
    try {
      const cleanUser = username.trim();
      const created = await onCreateUser({
        username: cleanUser,
        name: name.trim() || cleanUser,
        password,
        role,
      });
      setUsers((prev) => [...prev, created]);
      setUsername("");
      setName("");
      setPassword("");
      setRole("user");
      onNotify(`Đã tạo tài khoản ${created.username} (bậc ${ROLE_META[created.role].shortLabel}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tạo tài khoản thất bại.");
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (user: UserAccount, nextRole: UserRole) => {
    if (user.role === nextRole) return;
    setError("");
    try {
      const updated = await onUpdateUser(user.id, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      onNotify(`Đã đổi bậc của ${updated.username} thành ${ROLE_META[updated.role].shortLabel}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đổi được bậc tài khoản.");
    }
  };

  const handleResetPassword = async (user: UserAccount) => {
    if (resetPassword.length < 4) {
      setError("Mật khẩu mới phải tối thiểu 4 ký tự.");
      return;
    }
    setError("");
    try {
      await onUpdateUser(user.id, { password: resetPassword });
      setResetUserId(null);
      setResetPassword("");
      onNotify(`Đã đặt lại mật khẩu cho ${user.username}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đặt lại mật khẩu thất bại.");
    }
  };

  const handleDelete = async (user: UserAccount) => {
    setError("");
    try {
      await onDeleteUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      onNotify(`Đã xóa tài khoản ${user.username}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xóa tài khoản.");
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-purple-50 border border-purple-200 text-purple-700 shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Quản lý tài khoản (Admin / User / Guest)</h2>
            <p className="text-xs text-slate-500">
              Cấp quyền điều khiển tưới cho kỹ thuật viên (User), cấp quyền xem cho khách (Guest), hoặc quản trị toàn hệ thống (Admin).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Tải lại
        </button>
      </div>

      {/* Form thêm tài khoản mới */}
      <form onSubmit={handleCreate} className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3 text-xs">
        <div className="font-bold text-slate-800 inline-flex items-center gap-1.5">
          <UserPlus className="w-3.5 h-3.5 text-emerald-700" /> Tạo tài khoản mới
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            minLength={3}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Tên đăng nhập (VD: user1)"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên hiển thị (tùy chọn)"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
          />
          <input
            type="password"
            required
            minLength={4}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mật khẩu (>= 4 ký tự)"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
          >
            <option value="user">User — Điều khiển tưới</option>
            <option value="guest">Guest — Chỉ xem</option>
            <option value="admin">Admin — Quản trị</option>
          </select>
          <button
            type="submit"
            disabled={creating}
            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold disabled:opacity-40"
          >
            {creating ? "Đang tạo..." : "+ Thêm tài khoản"}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
          {error}
        </div>
      )}

      {/* Bảng danh sách tài khoản */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3 font-semibold">Tên đăng nhập / Tên</th>
              <th className="py-2 px-3 font-semibold">Bậc tài khoản</th>
              <th className="py-2 px-3 font-semibold">Quyền hạn</th>
              <th className="py-2 pl-3 text-right font-semibold">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => {
              const meta = ROLE_META[u.role];
              const isSelf = Boolean(
                currentUsername && (u.name === currentUsername || u.username === currentUsername) && u.role === "admin"
              );
              return (
                <React.Fragment key={u.id}>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-slate-900">{u.username}</div>
                      {u.name && u.name !== u.username && (
                        <div className="text-[11px] text-slate-500">{u.name}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={u.role}
                        onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-bold ${meta.badgeCls}`}
                      >
                        <option value="admin">Admin</option>
                        <option value="user">User</option>
                        <option value="guest">Guest</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-600 max-w-xs">{meta.description}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setResetUserId(resetUserId === u.id ? null : u.id);
                            setResetPassword("");
                          }}
                          title="Đặt lại mật khẩu"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => void handleDelete(u)}
                          title={isSelf ? "Không thể tự xóa tài khoản đang đăng nhập" : "Xóa tài khoản"}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-35"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {resetUserId === u.id && (
                    <tr className="bg-amber-50/60">
                      <td colSpan={4} className="py-2 px-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-amber-900">Đặt mật khẩu mới cho {u.username}:</span>
                          <input
                            type="password"
                            minLength={4}
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                            placeholder="Tối thiểu 4 ký tự"
                            className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => void handleResetPassword(u)}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                          >
                            Lưu mật khẩu
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetUserId(null);
                              setResetPassword("");
                            }}
                            className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700"
                          >
                            Hủy
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {!loading && users.length === 0 && (
              <tr>
                <td colSpan={4} className="py-4 text-center text-slate-500">
                  Chưa tải được tài khoản nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
