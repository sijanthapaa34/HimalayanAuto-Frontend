"use client";

// ADMIN MODULE — Staff & Users management
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { humanize, formatDate } from "@/lib/format";
import { effectivePermissions } from "@/lib/permissions";
import type { Role, StaffUser } from "@/lib/types";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { UserPlus, Pencil, KeyRound, UserCheck, UserX, ShieldCheck } from "lucide-react";

const ROLE_BADGE: Record<string, string> = {
  ADMIN: "bg-slate-800 text-white border-slate-800",
  SERVICE: "bg-sky-50 text-sky-700 border-sky-200",
  SALES: "bg-amber-50 text-amber-700 border-amber-200",
};

const PERMISSION_LABELS: Record<string, string> = {
  view_cost: "View cost prices",
  adjust_stock: "Adjust stock",
  apply_discount: "Apply discounts",
  record_payments: "Record payments",
  approve_discounts: "Approve discount requests",
  manage_users: "Manage users",
};

function RoleBadge({ role }: { role: string }) {
  return (
    <Badge variant="outline" className={`text-[11px] px-1.5 ${ROLE_BADGE[role] ?? "bg-slate-100 text-slate-700 border-slate-200"}`}>
      {humanize(role)}
    </Badge>
  );
}

function ActiveDot({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px]">
      <span className={`h-2 w-2 rounded-full ${active ? "bg-emerald-500" : "bg-red-500"}`} />
      <span className={active ? "text-emerald-700" : "text-red-600"}>{active ? "Active" : "Disabled"}</span>
    </span>
  );
}

function parsePerms(raw: string | null | undefined): string[] {
  try {
    const arr = JSON.parse(raw || "[]");
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// ============================================================
// Staff form dialog (add / edit)
// ============================================================

interface StaffFormInit {
  name: string;
  username: string;
  email: string;
  password: string;
  role: Role;
  phone: string;
}

function StaffFormDialog({
  open,
  staff,
  onOpenChange,
}: {
  open: boolean;
  staff: StaffUser | null;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<StaffFormInit>(() => ({
    name: staff?.name ?? "",
    username: staff?.username ?? "",
    email: staff?.email ?? "",
    password: "",
    role: (staff?.role ?? "SALES") as Role,
    phone: staff?.phone ?? "",
  }));
  const [extras, setExtras] = useState<string[]>(() => parsePerms(staff?.permissions));
  const [saving, setSaving] = useState(false);

  // NOTE: this dialog is mounted fresh by the parent (keyed on open) whenever it
  // is opened, so useState initializers above pick up the current `staff`.

  const save = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error("Name is required");
      if (!form.username.trim()) throw new Error("Username is required");
      if (!staff && !form.email.trim()) throw new Error("Email is required");
      if (!staff && form.password.length < 6) throw new Error("Password must be at least 6 characters");
      if (staff && form.password && form.password.length < 6) throw new Error("New password must be at least 6 characters");
      if (staff) {
        await api.patch(`/api/users?id=${staff.id}`, {
          name: form.name.trim(),
          role: form.role,
          phone: form.phone.trim() || undefined,
          permissions: extras,
          ...(form.password ? { password: form.password } : {}),
        });
      } else {
        await api.post("/api/users", {
          name: form.name.trim(),
          username: form.username.trim().toLowerCase(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          role: form.role,
          phone: form.phone.trim() || undefined,
          permissions: extras,
        });
      }
    },
    onSuccess: () => {
      toast.success(staff ? "Staff account updated" : "Staff account created");
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to save"),
  });

  const toggleExtra = (key: string) => {
    setExtras((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  };
  const isAdmin = form.role === "ADMIN";

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">{staff ? `Edit ${staff.name}` : "Add Staff"}</DialogTitle>
          <DialogDescription className="text-xs">
            Role defaults apply automatically — checked permissions are <span className="font-medium">extra grants</span> on top of the role.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Full name *</Label>
            <Input className="h-8 text-sm" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Suman Shrestha" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Username *</Label>
            <Input
              className="h-8 text-sm font-mono"
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              placeholder="lowercase, unique"
              disabled={!!staff}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Email *</Label>
            <Input
              className="h-8 text-sm"
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="name@cfmotor.com.np"
              disabled={!!staff}
            />
            {staff && <p className="text-[10px] text-muted-foreground">Email cannot be changed after creation.</p>}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Role *</Label>
            <Select value={form.role} onValueChange={(v) => setForm((f) => ({ ...f, role: v as Role }))}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ADMIN" className="text-xs">Admin</SelectItem>
                <SelectItem value="SERVICE" className="text-xs">Service</SelectItem>
                <SelectItem value="SALES" className="text-xs">Sales</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Phone</Label>
            <Input className="h-8 text-sm" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="98XXXXXXXX" />
          </div>
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">{staff ? "Reset password (optional)" : "Password * (min 6)"}</Label>
            <Input
              className="h-8 text-sm"
              type="password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={staff ? "Leave blank to keep current password" : "Minimum 6 characters"}
              autoComplete="new-password"
            />
          </div>

          <div className="col-span-2 space-y-2 rounded-md border p-3">
            <p className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-orange-600" /> Extra permissions
              {isAdmin && <span className="text-[10px] font-normal text-muted-foreground">(Admin always has all)</span>}
            </p>
            <div className="grid sm:grid-cols-2 gap-2">
              {Object.entries(PERMISSION_LABELS).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <Checkbox
                    checked={isAdmin || extras.includes(key)}
                    disabled={isAdmin}
                    onCheckedChange={() => toggleExtra(key)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={() => save.mutate()} disabled={saving}>
            {saving ? "Saving..." : staff ? "Save changes" : "Create staff"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Reset password dialog
// ============================================================

function ResetPasswordDialog({ staff, onClose }: { staff: StaffUser | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [pw, setPw] = useState("");
  const [saving, setSaving] = useState(false);

  // mounted fresh per target by the parent

  const reset = useMutation({
    mutationFn: async () => {
      if (!staff) throw new Error("No user selected");
      if (pw.length < 6) throw new Error("Password must be at least 6 characters");
      await api.patch(`/api/users?id=${staff.id}`, { password: pw });
    },
    onSuccess: () => {
      toast.success(`Password reset for ${staff?.username}`);
      onClose();
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to reset password"),
  });

  return (
    <Dialog open={!!staff} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Reset Password</DialogTitle>
          <DialogDescription className="text-xs">
            Set a new password for <span className="font-mono">{staff?.username}</span>. They will use it on next login.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <Label className="text-xs">New password (min 6)</Label>
          <Input className="h-8 text-sm" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" className="h-8 text-xs" onClick={() => reset.mutate()} disabled={saving}>
            {saving ? "Resetting..." : "Reset password"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Users view
// ============================================================

export function UsersView() {
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);
  const [toggleTarget, setToggleTarget] = useState<StaffUser | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: () => api.get<{ items: StaffUser[] }>("/api/users"),
  });
  const staff = data?.items ?? [];

  const toggleActive = useMutation({
    mutationFn: async (u: StaffUser) => {
      await api.patch(`/api/users?id=${u.id}`, { active: !u.active });
    },
    onSuccess: (_d, u) => {
      toast.success(u.active ? `${u.name} deactivated` : `${u.name} activated`);
      setToggleTarget(null);
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed to update status"),
  });

  const columns = useMemo(
    () => [
      {
        key: "name",
        header: "Name",
        render: (u: StaffUser) => (
          <div>
            <p className="font-medium text-slate-800">{u.name}</p>
            <p className="text-[11px] text-muted-foreground font-mono">@{u.username}</p>
          </div>
        ),
      },
      { key: "role", header: "Role", render: (u: StaffUser) => <RoleBadge role={u.role} /> },
      { key: "email", header: "Email", render: (u: StaffUser) => <span className="text-xs">{u.email}</span> },
      { key: "phone", header: "Phone", render: (u: StaffUser) => <span className="text-xs font-mono">{u.phone ? `+977 ${u.phone}` : "—"}</span> },
      {
        key: "permissions",
        header: "Permissions",
        render: (u: StaffUser) => {
          const perms = effectivePermissions({ role: u.role, permissions: parsePerms(u.permissions) });
          const shown = perms.slice(0, 3);
          const rest = perms.length - shown.length;
          return (
            <div className="flex flex-wrap gap-1 max-w-[220px]">
              {shown.map((p) => (
                <Badge key={p} variant="outline" className="text-[10px] px-1">
                  {PERMISSION_LABELS[p] ?? humanize(p)}
                </Badge>
              ))}
              {rest > 0 && (
                <Badge variant="outline" className="text-[10px] px-1 text-muted-foreground">
                  +{rest}
                </Badge>
              )}
            </div>
          );
        },
      },
      { key: "active", header: "Status", render: (u: StaffUser) => <ActiveDot active={u.active} /> },
      { key: "createdAt", header: "Created", render: (u: StaffUser) => <span className="text-xs text-muted-foreground">{formatDate(u.createdAt)}</span> },
      {
        key: "actions",
        header: "",
        className: "text-right w-44",
        render: (u: StaffUser) => {
          const isSelf = u.id === user?.id;
          return (
            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => {
                  setEditing(u);
                  setFormOpen(true);
                }}
              >
                <Pencil className="h-3 w-3 mr-1" /> Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setToggleTarget(u)}
                disabled={isSelf}
                title={isSelf ? "You cannot deactivate your own account" : undefined}
              >
                {u.active ? <UserX className="h-3 w-3 mr-1" /> : <UserCheck className="h-3 w-3 mr-1" />}
                {u.active ? "Deactivate" : "Activate"}
              </Button>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setResetTarget(u)}>
                <KeyRound className="h-3 w-3 mr-1" /> Reset
              </Button>
            </div>
          );
        },
      },
    ],
    [user?.id]
  );

  return (
    <div>
      <PageHeader title="Staff & Users" description="Manage staff accounts, roles and permissions" />

      <Card className="border shadow-none p-4">
        <DataTable<StaffUser>
          columns={columns}
          rows={staff}
          loading={isLoading}
          searchable
          searchPlaceholder="Search staff..."
          pageSize={10}
          toolbar={
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Add Staff
            </Button>
          }
        />
      </Card>

      {/* Mount dialogs fresh per target so their form state initializes from props */}
      {formOpen && (
        <StaffFormDialog key={editing?.id ?? "new"} open staff={editing} onOpenChange={setFormOpen} />
      )}

      {resetTarget && (
        <ResetPasswordDialog key={resetTarget.id} staff={resetTarget} onClose={() => setResetTarget(null)} />
      )}

      <ConfirmDialog
        open={!!toggleTarget}
        onOpenChange={(o) => !o && setToggleTarget(null)}
        title={toggleTarget?.active ? `Deactivate ${toggleTarget?.name}?` : `Activate ${toggleTarget?.name}?`}
        description={
          toggleTarget?.active
            ? "This staff member will no longer be able to log in. Their records remain intact."
            : "This staff member will be able to log in again with their existing credentials."
        }
        confirmLabel={toggleTarget?.active ? "Deactivate" : "Activate"}
        destructive={!!toggleTarget?.active}
        loading={toggleActive.isPending}
        onConfirm={() => toggleTarget && toggleActive.mutate(toggleTarget)}
      />
    </div>
  );
}
