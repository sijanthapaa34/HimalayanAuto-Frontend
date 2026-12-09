
"use client";

// ADMIN MODULE — Staff & Users management
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { humanize, formatDate, formatNepalDateTime } from "@/lib/format";
import type {
  CreateStaffUserRequest,
  StaffRole,
  StaffUser,
  StaffUserDetails,
  UpdateStaffUserRequest,
} from "@/lib/types";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  UserPlus,
  Pencil,
  UserCheck,
  UserX,
  Users,
  Wrench,
  Eye,
} from "lucide-react";

// ============================================================
// Types
// ============================================================

interface Technician {
  id: string;
  fullName: string;
  phone: string | null;
  permanentAddress: string | null;
  temporaryAddress: string | null;
  joinedDate: string | null;
  isActive: boolean | null;
  createdAt: string;
}

interface TechnicianPage {
  content: Technician[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

interface TechnicianForm {
  fullName: string;
  phone: string;
  permanentAddress: string;
  temporaryAddress: string;
  joinedDate: string;
}

// ============================================================
// Shared components
// ============================================================

const ROLE_BADGE: Record<string, string> = {
  ADMIN: "bg-slate-800 text-white border-slate-800",
  SERVICE: "bg-sky-50 text-sky-700 border-sky-200",
  SALES: "bg-amber-50 text-amber-700 border-amber-200",
};

function RoleBadge({ role }: { role: string }) {
  return (
    <Badge
      variant="outline"
      className={`text-[11px] px-1.5 ${
        ROLE_BADGE[role] ??
        "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {humanize(role)}
    </Badge>
  );
}

function ActiveDot({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px]">
      <span
        className={`h-2 w-2 rounded-full ${
          active ? "bg-emerald-500" : "bg-red-500"
        }`}
      />
      <span className={active ? "text-emerald-700" : "text-red-600"}>
        {active ? "Active" : "Disabled"}
      </span>
    </span>
  );
}

// ============================================================
// Staff form dialog (add / edit)
// ============================================================

interface StaffFormInit {
  fullName: string;
  email: string;
  password: string;
  roles: string[];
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
  const roleQuery = useQuery({
    queryKey: ["user-roles"],
    queryFn: () => api.get<StaffRole[]>("/api/users/roles"),
  });
  const detailsQuery = useQuery({
    queryKey: ["user-details", staff?.id],
    queryFn: () => api.get<StaffUserDetails>(`/api/users/${staff!.id}`),
    enabled: !!staff && open,
  });

  const [formOverrides, setFormOverrides] = useState<StaffFormInit | null>(null);
  const initialForm: StaffFormInit = {
    fullName: detailsQuery.data?.fullName ?? staff?.fullName ?? "",
    email: detailsQuery.data?.email ?? "",
    password: "",
    roles: detailsQuery.data?.roles ?? staff?.roles ?? [],
    phone: detailsQuery.data?.phone ?? "",
  };
  const form = formOverrides ?? initialForm;
  const setForm = (update: (current: StaffFormInit) => StaffFormInit) => {
    setFormOverrides((current) => update(current ?? initialForm));
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!form.fullName.trim()) throw new Error("Full name is required");
      if (roleQuery.isError) throw new Error("Unable to load role options");
      if (staff && !detailsQuery.data) {
        throw new Error("User details have not loaded");
      }
      if (!staff && !form.email.trim()) throw new Error("Email is required");
      if (!staff && form.password.length < 8) {
        throw new Error("Password must be at least 8 characters");
      }
      if (form.roles.length === 0) throw new Error("Select at least one role");

      const selectedRoleIds = (roleQuery.data ?? [])
        .filter((role) => form.roles.includes(role.slug))
        .map((role) => role.id);
      if (selectedRoleIds.length !== form.roles.length) {
        throw new Error("One or more selected roles are no longer available");
      }
      if (staff) {
        const request: UpdateStaffUserRequest = {
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          roleIds: selectedRoleIds,
        };
        await api.put<StaffUserDetails>(`/api/users/${staff.id}`, request);
      } else {
        const request: CreateStaffUserRequest = {
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          phone: form.phone.trim() || null,
          roleIds: selectedRoleIds,
        };
        await api.post<StaffUserDetails>("/api/users", request);
      }
    },
    onSuccess: () => {
      toast.success(
        staff ? "Staff account updated" : "Staff account created"
      );
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["users"] });
      if (staff) {
        qc.invalidateQueries({ queryKey: ["user-details", staff.id] });
      }
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Failed to save"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {staff ? `Edit ${staff.fullName}` : "Add Staff"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Staff access is determined by assigned roles.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Full name *</Label>
            <Input
              className="h-8 text-sm"
              value={form.fullName}
              disabled={Boolean(staff && (detailsQuery.isLoading || detailsQuery.isError))}
              onChange={(e) =>
                setForm((f) => ({ ...f, fullName: e.target.value }))
              }
              placeholder="e.g. Suman Shrestha"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Email *</Label>
            <Input
              className="h-8 text-sm"
              type="email"
              value={form.email}
              onChange={(e) =>
                setForm((f) => ({ ...f, email: e.target.value }))
              }
              placeholder="name@cfmotor.com.np"
              disabled={!!staff}
            />
            {staff && (
              <p className="text-[10px] text-muted-foreground">
                Email cannot be changed after creation.
              </p>
            )}
          </div>

          <div className="col-span-2 space-y-2">
            <Label className="text-xs">Roles *</Label>
            {roleQuery.isError ? (
              <p className="text-xs text-red-600">Could not load available roles.</p>
            ) : roleQuery.isLoading ? (
              <p className="text-xs text-muted-foreground">Loading roles...</p>
            ) : roleQuery.data?.length ? (
              <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
                {roleQuery.data.map((role) => (
                  <label key={role.id} className="flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={form.roles.includes(role.slug)}
                      disabled={Boolean(staff && (detailsQuery.isLoading || detailsQuery.isError))}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          roles: event.target.checked
                            ? [...current.roles, role.slug]
                            : current.roles.filter((slug) => slug !== role.slug),
                        }))
                      }
                    />
                    <span>
                      <span className="font-medium">{role.name}</span>
                      <span className="ml-1 text-muted-foreground">({role.slug})</span>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-xs text-red-600">No roles are available.</p>
            )}
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Phone</Label>
            <Input
              className="h-8 text-sm"
              value={form.phone}
              disabled={Boolean(staff && (detailsQuery.isLoading || detailsQuery.isError))}
              onChange={(e) =>
                setForm((f) => ({ ...f, phone: e.target.value }))
              }
              placeholder="98XXXXXXXX"
            />
          </div>

          {!staff && (
            <div className="col-span-2 space-y-1">
              <Label className="text-xs">Password * (minimum 8 characters)</Label>
              <Input
                className="h-8 text-sm"
                type="password"
                value={form.password}
                onChange={(e) =>
                  setForm((f) => ({ ...f, password: e.target.value }))
                }
                autoComplete="new-password"
              />
            </div>
          )}
        </div>
        {staff && detailsQuery.isLoading && (
          <p className="text-xs text-muted-foreground">Loading staff details...</p>
        )}
        {staff && detailsQuery.isError && (
          <p className="text-xs text-red-600">Could not load staff details. Close and reopen the form to retry.</p>
        )}

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => onOpenChange(false)}
            disabled={save.isPending}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={() => save.mutate()}
            disabled={
              save.isPending ||
              roleQuery.isLoading ||
              roleQuery.isError ||
              (Boolean(staff) &&
                (detailsQuery.isLoading || detailsQuery.isError || !detailsQuery.data))
            }
          >
            {save.isPending
              ? "Saving..."
              : staff
                ? "Save changes"
                : "Create staff"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StaffDetailsDialog({
  staff,
  onClose,
}: {
  staff: StaffUser | null;
  onClose: () => void;
}) {
  const detailsQuery = useQuery({
    queryKey: ["user-details", staff?.id],
    queryFn: () => api.get<StaffUserDetails>(`/api/users/${staff!.id}`),
    enabled: !!staff,
  });
  const details = detailsQuery.data;

  return (
    <Dialog open={!!staff} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">Staff Details</DialogTitle>
          <DialogDescription className="text-xs">
            Account information and assigned roles.
          </DialogDescription>
        </DialogHeader>

        {detailsQuery.isLoading ? (
          <p className="text-xs text-muted-foreground">Loading staff details...</p>
        ) : detailsQuery.isError ? (
          <div className="space-y-2">
            <p className="text-xs text-red-600">
              {detailsQuery.error instanceof Error
                ? detailsQuery.error.message
                : "Could not load staff details."}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void detailsQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : details ? (
          <div className="space-y-3">
            {[
              ["Full name", details.fullName],
              ["Email", details.email],
              ["Phone", details.phone],
              ["Last login", formatNepalDateTime(details.lastLoginAt)],
              ["Created", formatNepalDateTime(details.createdAt)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-[100px_1fr] gap-3 border-b pb-2 last:border-0"
              >
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-sm font-medium break-words">{value || "—"}</p>
              </div>
            ))}

            <div className="grid grid-cols-[100px_1fr] gap-3 border-b pb-2">
              <p className="text-xs text-muted-foreground">Roles</p>
              <div className="flex flex-wrap gap-1">
                {details.roles.length > 0
                  ? details.roles.map((role) => (
                      <RoleBadge key={role} role={role} />
                    ))
                  : "—"}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Status</p>
              <ActiveDot active={details.isActive} />
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={onClose}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Technician create dialog
// ============================================================

function TechnicianFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();

  const [form, setForm] = useState<TechnicianForm>({
    fullName: "",
    phone: "",
    permanentAddress: "",
    temporaryAddress: "",
    joinedDate: "",
  });

  const createTechnician = useMutation({
    mutationFn: async () => {
      if (!form.fullName.trim()) {
        throw new Error("Technician name is required");
      }

      await api.post("/api/technicians", {
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || undefined,
        permanentAddress: form.permanentAddress.trim() || undefined,
        temporaryAddress: form.temporaryAddress.trim() || undefined,
        joinedDate: form.joinedDate || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Technician added successfully");
      onOpenChange(false);
      qc.invalidateQueries({ queryKey: ["technicians"] });
    },
    onError: (e) =>
      toast.error(
        e instanceof Error ? e.message : "Failed to add technician"
      ),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            Add Technician
          </DialogTitle>
          <DialogDescription className="text-xs">
            Enter the technician's employment and contact information.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Full name *</Label>
            <Input
              className="h-8 text-sm"
              value={form.fullName}
              onChange={(e) =>
                setForm((f) => ({ ...f, fullName: e.target.value }))
              }
              placeholder="Technician full name"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Phone</Label>
            <Input
              className="h-8 text-sm"
              value={form.phone}
              onChange={(e) =>
                setForm((f) => ({ ...f, phone: e.target.value }))
              }
              placeholder="98XXXXXXXX"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Permanent address</Label>
            <Input
              className="h-8 text-sm"
              value={form.permanentAddress}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  permanentAddress: e.target.value,
                }))
              }
              placeholder="Permanent address"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Temporary address</Label>
            <Input
              className="h-8 text-sm"
              value={form.temporaryAddress}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  temporaryAddress: e.target.value,
                }))
              }
              placeholder="Temporary address"
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label className="text-xs">Joining date</Label>
            <Input
              className="h-8 text-sm"
              type="date"
              value={form.joinedDate}
              onChange={(e) =>
                setForm((f) => ({ ...f, joinedDate: e.target.value }))
              }
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => onOpenChange(false)}
            disabled={createTechnician.isPending}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            className="h-8 text-xs"
            onClick={() => createTechnician.mutate()}
            disabled={createTechnician.isPending}
          >
            {createTechnician.isPending ? "Creating..." : "Add Technician"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Technician details dialog
// ============================================================

function TechnicianDetailsDialog({
  technician,
  onClose,
}: {
  technician: Technician | null;
  onClose: () => void;
}) {
  const details = [
    ["Full name", technician?.fullName],
    ["Phone", technician?.phone],
    ["Permanent address", technician?.permanentAddress],
    ["Temporary address", technician?.temporaryAddress],
    [
      "Joining date",
      technician?.joinedDate
        ? formatDate(technician.joinedDate)
        : null,
    ],
    ["Created", technician?.createdAt ? formatDate(technician.createdAt) : null],
  ];

  return (
    <Dialog open={!!technician} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">
            Technician Details
          </DialogTitle>
          <DialogDescription className="text-xs">
            Complete technician information.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {details.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[130px_1fr] gap-3 border-b pb-2 last:border-0"
            >
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-sm font-medium break-words">
                {value || "—"}
              </p>
            </div>
          ))}

          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Status</p>
            {technician && (
              <ActiveDot active={technician.isActive === true} />
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={onClose}
          >
            Close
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

  // Main tab state
  const [activeTab, setActiveTab] = useState<"staff" | "technicians">(
    "staff"
  );

  // Staff state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [viewing, setViewing] = useState<StaffUser | null>(null);
  const [toggleTarget, setToggleTarget] = useState<StaffUser | null>(null);

  // Technician state
  const [technicianFormOpen, setTechnicianFormOpen] = useState(false);
  const [technicianDetails, setTechnicianDetails] =
    useState<Technician | null>(null);
  const [technicianStatusTarget, setTechnicianStatusTarget] = useState<{
    technician: Technician;
    active: boolean;
  } | null>(null);

  // ==========================================================
  // Staff queries and actions
  // ==========================================================

  const {
    data: staff = [],
    isLoading,
    isError: usersLoadFailed,
    error: usersLoadError,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: ["users"],
    queryFn: () => api.get<StaffUser[]>("/api/users"),
  });

  const toggleActive = useMutation({
    mutationFn: async (u: StaffUser) => {
      if (u.isActive) {
        await api.del<void>(`/api/users/${u.id}`);
      } else {
        await api.post<void>(`/api/users/${u.id}/activate`);
      }
    },
    onSuccess: (_d, u) => {
      toast.success(
        u.isActive ? `${u.fullName} deactivated` : `${u.fullName} activated`
      );
      setToggleTarget(null);
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) =>
      toast.error(
        e instanceof Error ? e.message : "Failed to update status"
      ),
  });

  const staffColumns = useMemo(
    () => [
      {
        key: "fullName",
        header: "Name",
        render: (u: StaffUser) => (
          <p className="font-medium text-slate-800">{u.fullName}</p>
        ),
      },
      {
        key: "roles",
        header: "Roles",
        render: (u: StaffUser) => (
          <div className="flex flex-wrap gap-1">
            {u.roles.length > 0
              ? u.roles.map((role) => <RoleBadge key={role} role={role} />)
              : "—"}
          </div>
        ),
      },
      {
        key: "isActive",
        header: "Status",
        render: (u: StaffUser) => <ActiveDot active={u.isActive} />,
      },
      {
        key: "actions",
        header: "",
        className: "text-right w-56",
        render: (u: StaffUser) => {
          const isSelf = u.id === user?.id;

          return (
            <div
              className="flex items-center justify-end gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setViewing(u)}
              >
                <Eye className="h-3 w-3 mr-1" />
                View
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => {
                  setEditing(u);
                  setFormOpen(true);
                }}
                disabled={!u.isActive}
                title={!u.isActive ? "Activate this account before editing" : undefined}
              >
                <Pencil className="h-3 w-3 mr-1" />
                Edit
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setToggleTarget(u)}
                disabled={isSelf}
                title={
                  isSelf
                    ? "You cannot deactivate your own account"
                    : undefined
                }
              >
                {u.isActive ? (
                  <UserX className="h-3 w-3 mr-1" />
                ) : (
                  <UserCheck className="h-3 w-3 mr-1" />
                )}
                {u.isActive ? "Deactivate" : "Activate"}
              </Button>
            </div>
          );
        },
      },
    ],
    [user?.id]
  );

  // ==========================================================
  // Technician queries and actions
  // ==========================================================

  const {
    data: technicianPage,
    isLoading: techniciansLoading,
  } = useQuery({
    queryKey: ["technicians"],
    queryFn: () =>
      api.get<TechnicianPage>(
        "/api/technicians?page=0&size=100&sort=fullName,asc"
      ),
    enabled: activeTab === "technicians",
  });

  const technicians = technicianPage?.content ?? [];

  const setTechnicianActive = useMutation({
    mutationFn: ({ technician, active }: {
      technician: Technician;
      active: boolean;
    }) =>
      api.patch<Technician>(`/api/technicians/${technician.id}/active`, { active }),
    onSuccess: (_updated, { technician, active }) => {
      toast.success(`${technician.fullName} ${active ? "activated" : "deactivated"}`);
      setTechnicianStatusTarget(null);
      qc.invalidateQueries({ queryKey: ["technicians"] });
    },
    onError: (e) =>
      toast.error(
        e instanceof Error ? e.message : "Failed to update technician status"
      ),
  });

  const technicianColumns = useMemo(
    () => [
      {
        key: "fullName",
        header: "Name",
        render: (t: Technician) => (
          <div>
            <p className="font-medium text-slate-800">{t.fullName}</p>
            <p className="text-[11px] text-muted-foreground">
              Technician
            </p>
          </div>
        ),
      },
      {
        key: "phone",
        header: "Phone",
        render: (t: Technician) => (
          <span className="text-xs font-mono">
            {t.phone ? `+977 ${t.phone}` : "—"}
          </span>
        ),
      },
      {
        key: "joinedDate",
        header: "Joining Date",
        render: (t: Technician) => (
          <span className="text-xs text-muted-foreground">
            {t.joinedDate ? formatDate(t.joinedDate) : "—"}
          </span>
        ),
      },
      {
        key: "isActive",
        header: "Status",
        render: (t: Technician) => (
          <ActiveDot active={t.isActive === true} />
        ),
      },
      {
        key: "actions",
        header: "",
        className: "text-right w-40",
        render: (t: Technician) => (
          <div
            className="flex items-center justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setTechnicianDetails(t)}
            >
              <Eye className="h-3 w-3 mr-1" />
              View
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              disabled={setTechnicianActive.isPending}
              onClick={() =>
                setTechnicianStatusTarget({ technician: t, active: !t.isActive })
              }
            >
              {t.isActive ? (
                <UserX className="h-3 w-3 mr-1" />
              ) : (
                <UserCheck className="h-3 w-3 mr-1" />
              )}
              {t.isActive ? "Deactivate" : "Activate"}
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div className="space-y-5">
      <PageHeader
        title="Staff & Users"
        description="Manage staff accounts, roles and technicians"
      />

      {/* Main tabs */}
      <div className="flex items-center gap-6 border-b">
        <button
          type="button"
          onClick={() => setActiveTab("staff")}
          className={`relative flex items-center gap-2 pb-3 text-sm font-medium transition-colors ${
            activeTab === "staff"
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Users className="h-4 w-4" />
          Staffs

          {activeTab === "staff" && (
            <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-primary" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("technicians")}
          className={`relative flex items-center gap-2 pb-3 text-sm font-medium transition-colors ${
            activeTab === "technicians"
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Wrench className="h-4 w-4" />
          Technicians

          {activeTab === "technicians" && (
            <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-primary" />
          )}
        </button>
      </div>

      {/* ======================================================
          STAFF TAB
      ====================================================== */}

      {activeTab === "staff" && (
        <Card className="border shadow-none p-4">
          {usersLoadFailed ? (
            <div className="flex items-center justify-between gap-3 text-sm text-red-600">
              <span>
                {usersLoadError instanceof Error
                  ? usersLoadError.message
                  : "Unable to load staff accounts."}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void refetchUsers()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <DataTable<StaffUser>
              columns={staffColumns}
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
                  <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                  Add Staff
                </Button>
              }
            />
          )}
        </Card>
      )}

      {/* ======================================================
          TECHNICIANS TAB
      ====================================================== */}

      {activeTab === "technicians" && (
        <Card className="border shadow-none p-4">
          <DataTable<Technician>
            columns={technicianColumns}
            rows={technicians}
            loading={techniciansLoading}
            searchable
            searchPlaceholder="Search technicians..."
            pageSize={10}
            toolbar={
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={() => setTechnicianFormOpen(true)}
              >
                <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                Add Technician
              </Button>
            }
          />
        </Card>
      )}

      {/* ======================================================
          STAFF DIALOGS
      ====================================================== */}

      {formOpen && (
        <StaffFormDialog
          key={editing?.id ?? "new"}
          open={formOpen}
          staff={editing}
          onOpenChange={setFormOpen}
        />
      )}

      <StaffDetailsDialog
        staff={viewing}
        onClose={() => setViewing(null)}
      />

      <ConfirmDialog
        open={!!toggleTarget}
        onOpenChange={(o) => !o && setToggleTarget(null)}
        title={
          toggleTarget?.isActive
            ? `Deactivate ${toggleTarget?.fullName}?`
            : `Activate ${toggleTarget?.fullName}?`
        }
        description={
          toggleTarget?.isActive
            ? "This staff member will no longer be able to log in. Their records remain intact."
            : "This staff member will be able to log in again with their existing credentials."
        }
        confirmLabel={toggleTarget?.isActive ? "Deactivate" : "Activate"}
        destructive={!!toggleTarget?.isActive}
        loading={toggleActive.isPending}
        onConfirm={() =>
          toggleTarget && toggleActive.mutate(toggleTarget)
        }
      />

      {/* ======================================================
          TECHNICIAN DIALOGS
      ====================================================== */}

      {technicianFormOpen && (
        <TechnicianFormDialog
          open={technicianFormOpen}
          onOpenChange={setTechnicianFormOpen}
        />
      )}

      <TechnicianDetailsDialog
        technician={technicianDetails}
        onClose={() => setTechnicianDetails(null)}
      />

      <ConfirmDialog
        open={!!technicianStatusTarget}
        onOpenChange={(open) => !open && setTechnicianStatusTarget(null)}
        title={`${technicianStatusTarget?.active ? "Activate" : "Deactivate"} ${technicianStatusTarget?.technician.fullName ?? "technician"}?`}
        description={
          technicianStatusTarget?.active
            ? "This technician will be marked active again. Their records and service history remain intact."
            : "This technician will be marked inactive. Their record and service history will remain intact."
        }
        confirmLabel={technicianStatusTarget?.active ? "Activate" : "Deactivate"}
        destructive={technicianStatusTarget?.active === false}
        loading={setTechnicianActive.isPending}
        onConfirm={() =>
          technicianStatusTarget &&
          setTechnicianActive.mutate(technicianStatusTarget)
        }
      />
    </div>
  );
}
