"use client";

/**
 * Submit button for server-action forms that asks for confirmation first.
 * Usage: <form action={deleteThing}><ConfirmButton>Delete</ConfirmButton></form>
 */
export function ConfirmButton({
  children,
  message = "Are you sure? This cannot be undone.",
  className = "btn-danger",
}: {
  children: React.ReactNode;
  message?: string;
  className?: string;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
