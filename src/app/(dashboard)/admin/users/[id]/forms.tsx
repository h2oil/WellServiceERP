"use client";

import { useFormState, useFormStatus } from "react-dom";

import { ROLES, ROLE_LABELS, type Role } from "@/lib/constants";
import { resetPassword, updateProfile, type ActionState } from "../actions";

const initialState: ActionState = {};

function SubmitButton({ children, pendingLabel }: { children: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? pendingLabel : children}
    </button>
  );
}

function FormMessages({ state }: { state: ActionState }) {
  return (
    <>
      {state.error && <p className="text-sm font-medium text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm font-medium text-emerald-600">{state.success}</p>
      )}
    </>
  );
}

export function ProfileForm({
  user,
  isSelf,
}: {
  user: {
    id: string;
    name: string | null;
    jobTitle: string | null;
    phone: string | null;
    role: Role;
    isActive: boolean;
  };
  isSelf: boolean;
}) {
  const [state, formAction] = useFormState(updateProfile, initialState);

  return (
    <form action={formAction} className="grid gap-4 p-4 sm:grid-cols-2">
      <input type="hidden" name="userId" value={user.id} />
      <div>
        <label className="label" htmlFor="profile-name">
          Name
        </label>
        <input
          id="profile-name"
          name="name"
          className="input"
          defaultValue={user.name ?? ""}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="profile-jobTitle">
          Job title
        </label>
        <input
          id="profile-jobTitle"
          name="jobTitle"
          className="input"
          defaultValue={user.jobTitle ?? ""}
          placeholder="Optional"
        />
      </div>
      <div>
        <label className="label" htmlFor="profile-phone">
          Phone
        </label>
        <input
          id="profile-phone"
          name="phone"
          className="input"
          defaultValue={user.phone ?? ""}
          placeholder="Optional"
        />
      </div>
      <div>
        <label className="label" htmlFor="profile-role">
          Role
        </label>
        {isSelf && <input type="hidden" name="role" value={user.role} />}
        <select
          id="profile-role"
          name={isSelf ? undefined : "role"}
          className="input"
          defaultValue={user.role}
          disabled={isSelf}
          title={isSelf ? "You cannot change your own role" : undefined}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        {isSelf && <input type="hidden" name="isActive" value="on" />}
        <input
          id="profile-isActive"
          name={isSelf ? undefined : "isActive"}
          type="checkbox"
          defaultChecked={user.isActive}
          disabled={isSelf}
          className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
        />
        <label htmlFor="profile-isActive" className="text-sm text-ink-700">
          Active — can sign in and use the system
          {isSelf && <span className="ml-1 text-xs text-ink-400">(your own account)</span>}
        </label>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
        <FormMessages state={state} />
      </div>
    </form>
  );
}

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, formAction] = useFormState(resetPassword, initialState);

  return (
    <form action={formAction} className="grid gap-4 p-4 sm:grid-cols-2">
      <input type="hidden" name="userId" value={userId} />
      <div className="sm:col-span-2">
        <label className="label" htmlFor="reset-password">
          New demo-login password
        </label>
        <input
          id="reset-password"
          name="password"
          type="password"
          className="input"
          placeholder="Min 8 characters"
          autoComplete="new-password"
          required
          minLength={8}
        />
        <p className="mt-1 text-xs text-ink-400">
          Sets (or replaces) the password used for the email &amp; password demo login.
        </p>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <SubmitButton pendingLabel="Setting…">Set password</SubmitButton>
        <FormMessages state={state} />
      </div>
    </form>
  );
}
