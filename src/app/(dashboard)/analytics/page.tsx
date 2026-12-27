import "@fontsource/dm-serif-display/latin-400.css";
import "@fontsource-variable/dm-sans";
import "@/components/dashboard/bloom.css";
import "@/components/analytics/style.css";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { iso, localDate } from "@/modules/garden/growth";
import Analytics from "@/components/analytics/analytics";
export default async function Page() {
  const owner = await currentUser();
  if (!owner) redirect("/login");
  return <Analytics today={iso(localDate(owner.timezone))} />;
}
