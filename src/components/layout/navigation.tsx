import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  House,
  Leaf,
  Target,
  CalendarCheck,
  BookOpen,
  Wallet,
  ChartColumn,
  Settings,
  Bell,
  Sun,
  Search,
  Menu,
} from "lucide-react";
import { useState } from "react";
import type { Goal } from "@/modules/garden/service";

const items = [
  House,
  Leaf,
  Target,
  CalendarCheck,
  BookOpen,
  Wallet,
  ChartColumn,
  Settings,
];
const names = [
  "Dashboard",
  "Garden",
  "Goals",
  "Habits",
  "Note",
  "Finance",
  "Analytics",
  "Settings",
];
// The Note section keeps its original /journal address.
export function sectionHref(name: string) {
  return name === "Note" ? "/journal" : "/" + name.toLowerCase();
}
export function Sidebar({
  linksOnly = false,
  show,
  close,
}: {
  linksOnly?: boolean;
  show: (name: string) => void;
  close: () => void;
}) {
  const path = usePathname();
  return (
    <aside>
      <div className="brand">
        <Image
          src="/images/plants/branch.webp"
          width={75}
          height={75}
          alt=""
          unoptimized
        />
        bloom.<small>Your life, growing beautifully.</small>
      </div>
      <nav>
        {items.map((Icon, i) => {
          const name = names[i],
            href = sectionHref(name);
          const label = (
            <>
              <Icon />
              <span>{name}</span>
            </>
          );
          const hasPage =
            i < 2 ||
            name === "Habits" ||
            name === "Note" ||
            name === "Finance" ||
            name === "Analytics";
          if (linksOnly && !hasPage) return null;
          return hasPage ? (
            <Link
              href={href}
              key={name}
              title={name}
              aria-current={path === href ? "page" : undefined}
              onClick={close}
            >
              {label}
            </Link>
          ) : (
            <button
              title={name}
              key={name}
              onClick={() => {
                close();
                show(name);
              }}
            >
              {label}
            </button>
          );
        })}
      </nav>
      <div className="glass note">
        <Image src="/images/plants/seed.webp" width={56} height={52} alt="" unoptimized />
        <h2>Keep going!</h2>Your garden
        <br />
        is counting on you ♡
      </div>
    </aside>
  );
}
export function Topbar({
  goals,
  name,
  menu,
  show,
  select,
}: {
  goals: Goal[];
  name: string;
  menu: () => void;
  show: (s: string) => void;
  select: (g: Goal) => void;
}) {
  const [query, set] = useState("");
  const matches = goals.filter((g) =>
    g.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function choose(g: Goal) {
    set("");
    select(g);
  }
  return (
    <header className="flex items-center gap-3">
      <button className="menu glass" aria-label="Open navigation" onClick={menu}>
        <Menu />
      </button>
      <div className="search glass">
        <Search size={21} />
        <input
          type="search"
          placeholder="Search anything..."
          aria-label="Search goals"
          value={query}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") set("");
            if (e.key === "Enter" && matches[0]) choose(matches[0]);
          }}
        />
        {query && (
          <div className="results glass">
            {matches.map((g) => (
              <button key={g.id} onClick={() => choose(g)}>
                {g.name}
              </button>
            ))}
            {!matches.length && "No matching goals"}
          </div>
        )}
      </div>
      <div className="weather glass" title="Demo weather">
        <Sun size={32} color="#de942d" fill="#ffc653" />
        <span>
          21°C<small>Sunny</small>
        </span>
      </div>
      <button
        aria-label="Notifications"
        className="glass bell"
        onClick={() => show("Notifications")}
      >
        <Bell />
      </button>
      <button aria-label="Profile" onClick={() => show("Profile")}>
        <Image
          src="/images/plants/avatar.webp"
          width={56}
          height={56}
          alt={name}
          unoptimized
        />
      </button>
    </header>
  );
}
