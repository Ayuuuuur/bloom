import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { garden } from "@/modules/garden/service";
import Bloom from "./bloom";
export default async function PrivateGarden() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <Bloom initial={await garden(user)} key={user.id} />;
}
