"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";

import { ROLES, ROLE_LABELS } from "@/lib/constants";
import { inviteUser, type ActionState } from "./actions";

const initialState: ActionState = {};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Adding…" : "Add user"}
    </button>
  );
}

export function InviteUserForm() {
  const [state, formAction] = useFormState(inviteUser, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div>
        <label className="label" htmlFor="invite-name">
          Name
        </label>
        <input id="invite-name" name="name" className="input" required placeholder="Full name" />
      </div>
      <div>
        <label className="label" htmlFor="invite-email">
          Email
        </label>
        <input
          id="invite-email"
          name="email"
          type="email"
          className="input"
          required
          placeholder="name@h2oil.co.uk"
        />
      </div>
      <div>
        <label className="label" htmlFor="invite-role">
          Role
        </label>
        <select id="invite-role" name="role" className="input" defaultValue="VIEWER">
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="invite-jobTitle">
          Job title
        </label>
        <input id="invite-jobTitle" name="jobTitle" className="input" placeholder="Optional" />
      </div>
      <div>
        <label className="label" htmlFor="invite-password">
          Temporary password
        </label>
        <input
          id="invite-password"
          name="password"
          type="password"
          className="input"
          placeholder="Optional — min 8 characters"
          autoComplete="new-password"
        />
      </div>
      <div className="flex items-end">
        <SubmitButton />
      </div>
      <p className="text-xs text-ink-400 sm:col-span-2 lg:col-span-3">
        With a temporary password the user can sign in via the demo login; without one they
        will be matched by email when they first sign in with Google.
      </p>
      {state.error && (
        <p className="text-sm font-medium text-red-600 sm:col-span-2 lg:col-span-3">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="text-sm font-medium text-emerald-600 sm:col-span-2 lg:col-span-3">
          {state.success}
        </p>
      )}
    </form>
  );
}
