-- CreateEnum
CREATE TYPE "JournalMood" AS ENUM ('Happy', 'Calm', 'Grateful', 'Motivated', 'Neutral', 'Sad', 'Stressed');

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "mood" "JournalMood" NOT NULL,
    "entryDate" DATE NOT NULL,
    "isFavorite" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalTag" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,

    CONSTRAINT "JournalTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_JournalEntryToJournalTag" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_JournalEntryToJournalTag_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "JournalEntry_userId_entryDate_id_idx" ON "JournalEntry"("userId", "entryDate", "id");

-- CreateIndex
CREATE UNIQUE INDEX "JournalTag_userId_normalizedName_key" ON "JournalTag"("userId", "normalizedName");

-- CreateIndex
CREATE INDEX "_JournalEntryToJournalTag_B_index" ON "_JournalEntryToJournalTag"("B");

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalTag" ADD CONSTRAINT "JournalTag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_JournalEntryToJournalTag" ADD CONSTRAINT "_JournalEntryToJournalTag_A_fkey" FOREIGN KEY ("A") REFERENCES "JournalEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_JournalEntryToJournalTag" ADD CONSTRAINT "_JournalEntryToJournalTag_B_fkey" FOREIGN KEY ("B") REFERENCES "JournalTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

