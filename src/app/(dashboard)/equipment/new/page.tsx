import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/rbac";

import { createEquipment } from "../actions";
import { EquipmentForm } from "../equipment-form";

export const metadata = { title: "New Equipment" };

export default async function NewEquipmentPage() {
  await requireUser();

  return (
    <>
      <PageHeader
        title="New equipment"
        subtitle="Add a unit to the fleet register"
        actions={
          <Link href="/equipment" className="btn-secondary">
            Back to register
          </Link>
        }
      />
      <div className="card max-w-3xl p-6">
        <EquipmentForm action={createEquipment} submitLabel="Create equipment" />
      </div>
    </>
  );
}
