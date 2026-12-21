import { redirect } from "next/navigation";
import { getSessionUser, getUserPlanTier } from "@/lib/api-keys";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/auth");
  }
  const tier = await getUserPlanTier(user.id);
  return <DashboardClient user={user} planTier={tier} />;
}
