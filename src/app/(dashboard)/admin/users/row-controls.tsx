"use client";

import { useEffect, useState, useTransition } from "react";

import { ROLES, ROLE_LABELS, type Role } from "@/lib/constants";
import { toggleActive, updateRole } from "./actions";

/** Inline role selector — disabled for the signed-in admin's own row. */
export function RoleSelect({
  userId,
  role,
  disabled,
}: {
  userId: string;
  role: Role;
  disabled?: boolean;
}) {
  const [value, setValue] = useState<string>(role);
  const [pending, startTransition] = useTransition();

  useEffect(() => setValue(role), [role]);

  return (
    <select
      className="input w-44 py-1.5"
      value={value}
      disabled={disabled || pending}
      title={disabled ? "You cannot change your own role" : "Change role"}
      onChange={(e) => {
        const next = e.target.value;
        setValue(next);
        startTransition(async () => {
          const result = await updateRole(userId, next);
          if (result?.error) {
            alert(result.error);
            setValue(role);
          }
        });
      }}
    >
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]}
        </option>
      ))}
    </select>
  );
}

/** Activate / deactivate button — disabled for the signed-in admin's own row. */
export function ActiveToggle({
  userId,
  isActive,
  name,
  disabled,
}: {
  userId: string;
  isActive: boolean;
  name: string;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      className={`${isActive ? "btn-danger" : "btn-secondary"} px-2.5 py-1 text-xs`}
      disabled={disabled || pending}
      title={disabled ? "You cannot deactivate your own account" : undefined}
      onClick={() => {
        if (
          isActive &&
          !confirm(`Deactivate ${name}? They will no longer be able to sign in.`)
        ) {
          return;
        }
        startTransition(async () => {
          const result = await toggleActive(userId);
          if (result?.error) alert(result.error);
        });
      }}
    >
      {pending ? "Saving…" : isActive ? "Deactivate" : "Activate"}
    </button>
  );
}
