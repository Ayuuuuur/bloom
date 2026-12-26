import "server-only";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { atomic, type Tx } from "@/lib/transaction";
import { found } from "@/lib/errors";
import type { entryInput, editEntry, listInput } from "@/validations/journal";
import { iso } from "@/modules/garden/growth";

const tagsSelect = {
  select: { id: true, name: true },
  orderBy: { name: "asc" },
} as const;
const summary = {
  id: true,
  title: true,
  mood: true,
  entryDate: true,
  isFavorite: true,
  createdAt: true,
  updatedAt: true,
  tags: tagsSelect,
} as const;
const entrySelect = { ...summary, content: true };
type Summary = Prisma.JournalEntryGetPayload<{ select: typeof summary }>;
function view<T extends Summary>(entry: T) {
  return {
    ...entry,
    entryDate: iso(entry.entryDate),
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}
export type Entry = ReturnType<
  typeof view<Prisma.JournalEntryGetPayload<{ select: typeof entrySelect }>>
>;
export async function listEntries(userId: string, query: z.infer<typeof listInput>) {
  const { q, from, to, favorite, page } = query;
  const where: Prisma.JournalEntryWhereInput = {
    userId,
    ...(from || to
      ? {
          entryDate: {
            gte: from ? new Date(from) : undefined,
            lte: to ? new Date(to) : undefined,
          },
        }
      : {}),
    ...(favorite ? { isFavorite: favorite === "true" } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { content: { contains: q, mode: "insensitive" } },
            { tags: { some: { userId, name: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {}),
  };
  const size = 12;
  const entries = await prisma.journalEntry.findMany({
    where,
    select: summary,
    orderBy: [{ entryDate: "desc" }, { id: "desc" }],
    skip: (page - 1) * size,
    take: size + 1,
  });
  return {
    entries: entries.slice(0, size).map(view),
    page,
    hasMore: page < 10000 && entries.length > size,
  };
}
export async function getEntry(userId: string, id: string) {
  return view(
    found(
      await prisma.journalEntry.findUnique({
        where: { id, userId },
        select: entrySelect,
      }),
    ),
  );
}
export function createTag(userId: string, name: string, db: Tx = prisma) {
  const normalizedName = name.toLowerCase();
  return db.journalTag.upsert({
    where: { userId_normalizedName: { userId, normalizedName } },
    create: { userId, name, normalizedName },
    update: {},
    select: { id: true, name: true },
  });
}
async function resolveTags(userId: string, names: string[], db: Tx) {
  const unique = new Map(names.map((name) => [name.toLowerCase(), name]));
  const tags = [];
  for (const [, name] of [...unique].sort(([left], [right]) => left.localeCompare(right)))
    tags.push({ id: (await createTag(userId, name, db)).id });
  return tags;
}
export function createEntry(
  userId: string,
  { entryDate, tags = [], ...input }: z.infer<typeof entryInput>,
) {
  return atomic(async (db) =>
    view(
      await db.journalEntry.create({
        data: {
          ...input,
          userId,
          entryDate: new Date(entryDate),
          tags: { connect: await resolveTags(userId, tags, db) },
        },
        select: entrySelect,
      }),
    ),
  );
}
export function updateEntry(
  userId: string,
  id: string,
  { entryDate, tags, ...input }: z.infer<typeof editEntry>,
) {
  return atomic(async (db) =>
    view(
      await db.journalEntry.update({
        where: { id, userId },
        data: {
          ...input,
          entryDate: entryDate ? new Date(entryDate) : undefined,
          tags: tags ? { set: await resolveTags(userId, tags, db) } : undefined,
        },
        select: entrySelect,
      }),
    ),
  );
}
export function deleteEntry(userId: string, id: string) {
  return prisma.journalEntry.delete({ where: { id, userId }, select: { id: true } });
}
export async function calendar(userId: string, month: string) {
  const start = new Date(month + "-01"),
    end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const groups = await prisma.journalEntry.groupBy({
    by: ["entryDate", "mood"],
    where: { userId, entryDate: { gte: start, lt: end } },
    _count: { _all: true },
    orderBy: [{ entryDate: "asc" }, { mood: "asc" }],
  });
  return groups.map(({ entryDate, mood, _count }) => ({
    date: iso(entryDate),
    mood,
    count: _count._all,
  }));
}
