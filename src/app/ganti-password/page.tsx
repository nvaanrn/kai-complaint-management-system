import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ChangePasswordForm from "@/components/ChangePasswordForm";

export const dynamic = "force-dynamic";

export default async function GantiPasswordPage() {
  const user = await getCurrentUser({ allowPendingPasswordChange: true });

  if (!user) {
    redirect("/login");
  }

  if (!user.mustChangePassword) {
    redirect("/dashboard");
  }

  return <ChangePasswordForm nipp={user.nipp} name={user.name} role={user.role} />;
}
