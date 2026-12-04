"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  reasonInput,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  reasonInput?: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    placeholder?: string;
    maxLength?: number;
    required?: boolean;
  };
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        {reasonInput && (
          <label className="space-y-1 text-sm">
            <span className="text-xs font-medium">
              {reasonInput.label}
              {reasonInput.required ? " *" : ""}
            </span>
            <Textarea
              value={reasonInput.value}
              onChange={(event) => reasonInput.onChange(event.target.value)}
              placeholder={reasonInput.placeholder}
              maxLength={reasonInput.maxLength}
              disabled={loading}
              className="min-h-20 text-sm"
            />
          </label>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={
              loading ||
              (reasonInput?.required === true && !reasonInput.value.trim())
            }
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            className={destructive ? "bg-red-600 hover:bg-red-700 text-white" : ""}
          >
            {loading && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
