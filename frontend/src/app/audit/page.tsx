import { redirect } from "next/navigation";

export default function AuditRedirectPage() {
  redirect("/admin?tab=audit");
}
