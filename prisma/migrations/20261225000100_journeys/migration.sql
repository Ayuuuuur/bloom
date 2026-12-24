BEGIN;
ALTER TABLE "Goal" ADD COLUMN "durationDays" INTEGER, ADD COLUMN "startDate" DATE,
 ALTER COLUMN "targetValue" DROP NOT NULL, ALTER COLUMN "unit" DROP NOT NULL;
ALTER TABLE "Plant" ALTER COLUMN "growthPercentage" DROP NOT NULL;
ALTER TABLE "WateringEvent" ALTER COLUMN "growthBefore" DROP NOT NULL,
 ALTER COLUMN "growthAfter" DROP NOT NULL, ADD COLUMN "daysBefore" INTEGER, ADD COLUMN "daysAfter" INTEGER;
ALTER TABLE "TaskCompletion" ADD COLUMN "goalId" TEXT, ADD COLUMN "completionDate" DATE,
 ALTER COLUMN "taskId" DROP NOT NULL;

-- Keep every original task and event, but credit only the first occurrence per day.
WITH history AS (
 SELECT c.id, t."goalId", t."scheduledDate",
 row_number() OVER (PARTITION BY t."goalId",t."scheduledDate" ORDER BY c."completedAt",c.id) AS seq
 FROM "TaskCompletion" c JOIN "DailyTask" t ON t.id=c."taskId"
)
UPDATE "TaskCompletion" c SET "goalId"=h."goalId",
 "completionDate"=CASE WHEN h.seq=1 THEN h."scheduledDate" END
FROM history h WHERE c.id=h.id;
ALTER TABLE "TaskCompletion" ALTER COLUMN "goalId" SET NOT NULL,
 ADD CONSTRAINT "TaskCompletion_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 ADD CONSTRAINT dated_checkin CHECK ("completionDate" IS NOT NULL OR "taskId" IS NOT NULL);
CREATE UNIQUE INDEX "TaskCompletion_goalId_completionDate_key" ON "TaskCompletion"("goalId","completionDate");
CREATE INDEX "TaskCompletion_userId_completionDate_idx" ON "TaskCompletion"("userId","completionDate");

-- Prisma stores instants as UTC timestamps without a timezone.
UPDATE "Goal" g SET "startDate"=(g."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE u.timezone)::date
 FROM "User" u WHERE u.id=g."userId";
CREATE TEMP TABLE counts ON COMMIT DROP AS
 SELECT g.id, count(c."completionDate")::integer AS days FROM "Goal" g
 LEFT JOIN "TaskCompletion" c ON c."goalId"=g.id GROUP BY g.id;
UPDATE "Goal" g SET "durationDays"=greatest(1,c.days,
 CASE WHEN g.status='COMPLETED' AND c.days>0 THEN c.days
 WHEN lower(g.unit) IN ('day','days') THEN least(36500,ceil(g."targetValue"))::integer
 WHEN g.deadline>=g."startDate" THEN g.deadline-g."startDate"+1
 ELSE 30 END) FROM counts c WHERE c.id=g.id;
ALTER TABLE "Goal" ALTER COLUMN "startDate" SET NOT NULL, ALTER COLUMN "durationDays" SET NOT NULL,
 ADD CONSTRAINT positive_duration CHECK ("durationDays">0);
UPDATE "Goal" g SET status=CASE WHEN c.days=g."durationDays" THEN 'COMPLETED'::"Status" ELSE 'ACTIVE'::"Status" END
 FROM counts c WHERE g.id=c.id AND g.status<>'ARCHIVED';
UPDATE "Plant" p SET "growthStage"=(CASE WHEN c.days=0 THEN 'Seed'
 WHEN c.days>=g."durationDays" THEN 'Blooming'
 WHEN c.days*10>=g."durationDays"*6 THEN 'Developing'
 WHEN c.days*10>=g."durationDays"*3 THEN 'Growing'
 ELSE 'Sprout' END)::"Stage"
 FROM counts c JOIN "Goal" g ON g.id=c.id WHERE p."goalId"=g.id;
COMMIT;
