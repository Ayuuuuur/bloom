import "@fontsource/dm-serif-display/latin-400.css";
import "@fontsource-variable/dm-sans";
import "@/components/dashboard/bloom.css";
import "@/components/journal/journal.css";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { iso, localDate } from "@/modules/garden/growth";
import Journal from "@/components/journal/journal";
export default async function Page() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <Journal today={iso(localDate(user.timezone))} />;
}
