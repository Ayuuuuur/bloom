import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { garden } from "@/modules/garden/service";
import { overview, habits } from "@/modules/habits/service";
import Bloom from "./bloom";
export default async function PrivateGarden() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [initial, routines, archives] = await Promise.all([
    garden(user),
    overview(user),
    habits(user, true),
  ]);
  return (
    <Bloom initial={initial} routines={routines} archives={archives} key={user.id} />
  );
}
