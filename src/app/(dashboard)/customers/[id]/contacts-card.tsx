import type { Contact } from "@prisma/client";

import { ConfirmButton } from "@/components/confirm-button";

import { addContact, deleteContact, updateContact } from "../actions";

export function ContactsCard({
  customerId,
  contacts,
  writable,
}: {
  customerId: string;
  contacts: Contact[];
  writable: boolean;
}) {
  return (
    <section className="card">
      <header className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-900">Contacts</h2>
        <span className="text-xs text-ink-400">{contacts.length}</span>
      </header>

      {contacts.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-ink-400">No contacts yet.</p>
      ) : (
        <ul className="divide-y divide-ink-100">
          {contacts.map((contact) => (
            <li key={contact.id} className="px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink-900">
                    {contact.name}
                    {contact.isPrimary && (
                      <span className="ml-2 inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-600 ring-1 ring-inset ring-brand-600/20">
                        Primary
                      </span>
                    )}
                  </p>
                  {contact.jobTitle && <p className="text-xs text-ink-500">{contact.jobTitle}</p>}
                  {(contact.email || contact.phone) && (
                    <p className="mt-0.5 text-xs text-ink-500">
                      {contact.email && (
                        <a
                          href={`mailto:${contact.email}`}
                          className="text-brand-600 hover:underline"
                        >
                          {contact.email}
                        </a>
                      )}
                      {contact.email && contact.phone && (
                        <span className="mx-1.5 text-ink-300">·</span>
                      )}
                      {contact.phone}
                    </p>
                  )}
                  {contact.notes && <p className="mt-1 text-xs text-ink-400">{contact.notes}</p>}
                </div>
                {writable && (
                  <form action={deleteContact.bind(null, contact.id)}>
                    <ConfirmButton
                      message={`Delete contact ${contact.name}? This cannot be undone.`}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Delete
                    </ConfirmButton>
                  </form>
                )}
              </div>
              {writable && (
                <details className="mt-1.5">
                  <summary className="cursor-pointer text-xs font-medium text-brand-600 hover:underline">
                    Edit
                  </summary>
                  <form
                    action={updateContact.bind(null, contact.id)}
                    className="mt-3 rounded-md border border-ink-200 bg-ink-50/50 p-3"
                  >
                    <ContactFields contact={contact} />
                    <button type="submit" className="btn-primary mt-3">
                      Save contact
                    </button>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}

      {writable && (
        <details className="border-t border-ink-200">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-brand-600 hover:bg-ink-50">
            + Add contact
          </summary>
          <form action={addContact.bind(null, customerId)} className="border-t border-ink-100 p-4">
            <ContactFields />
            <button type="submit" className="btn-primary mt-3">
              Add contact
            </button>
          </form>
        </details>
      )}
    </section>
  );
}

function ContactFields({ contact }: { contact?: Contact }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label">Name</label>
        <input
          name="name"
          className="input"
          required
          maxLength={160}
          defaultValue={contact?.name ?? ""}
        />
      </div>
      <div>
        <label className="label">Job title</label>
        <input name="jobTitle" className="input" defaultValue={contact?.jobTitle ?? ""} />
      </div>
      <div>
        <label className="label">Phone</label>
        <input name="phone" className="input" defaultValue={contact?.phone ?? ""} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Email</label>
        <input name="email" type="email" className="input" defaultValue={contact?.email ?? ""} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Notes</label>
        <input name="notes" className="input" defaultValue={contact?.notes ?? ""} />
      </div>
      <label className="flex items-center gap-2 text-sm text-ink-700 sm:col-span-2">
        <input
          type="checkbox"
          name="isPrimary"
          className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
          defaultChecked={contact?.isPrimary ?? false}
        />
        Primary contact
      </label>
    </div>
  );
}
