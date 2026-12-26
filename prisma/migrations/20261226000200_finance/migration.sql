-- CreateEnum
CREATE TYPE "FinanceType" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "BillingFrequency" AS ENUM ('WEEKLY', 'MONTHLY', 'YEARLY');

-- CreateTable
CREATE TABLE "FinanceCategory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "FinanceType" NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,

    CONSTRAINT "FinanceCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "FinanceType" NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "categoryId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "transactionDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "month" DATE NOT NULL,
    "limit" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavingsGoal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target" DECIMAL(18,4) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "deadline" DATE,

    CONSTRAINT "SavingsGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavingsContribution" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "contributionDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavingsContribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(18,4) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "frequency" "BillingFrequency" NOT NULL,
    "nextBillingDate" DATE NOT NULL,
    "billingAnchor" INTEGER NOT NULL,
    "categoryId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCategory_userId_type_normalizedName_key" ON "FinanceCategory"("userId", "type", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCategory_userId_id_type_key" ON "FinanceCategory"("userId", "id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCategory_userId_id_key" ON "FinanceCategory"("userId", "id");

-- CreateIndex
CREATE INDEX "Transaction_userId_transactionDate_id_idx" ON "Transaction"("userId", "transactionDate", "id");

-- CreateIndex
CREATE INDEX "Transaction_userId_categoryId_currency_transactionDate_idx" ON "Transaction"("userId", "categoryId", "currency", "transactionDate");

-- CreateIndex
CREATE UNIQUE INDEX "Budget_userId_month_currency_categoryId_key" ON "Budget"("userId", "month", "currency", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "SavingsGoal_userId_id_key" ON "SavingsGoal"("userId", "id");

-- CreateIndex
CREATE INDEX "SavingsContribution_userId_goalId_contributionDate_idx" ON "SavingsContribution"("userId", "goalId", "contributionDate");

-- CreateIndex
CREATE INDEX "Subscription_userId_active_nextBillingDate_idx" ON "Subscription"("userId", "active", "nextBillingDate");

-- AddForeignKey
ALTER TABLE "FinanceCategory" ADD CONSTRAINT "FinanceCategory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_userId_categoryId_type_fkey" FOREIGN KEY ("userId", "categoryId", "type") REFERENCES "FinanceCategory"("userId", "id", "type") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_userId_categoryId_fkey" FOREIGN KEY ("userId", "categoryId") REFERENCES "FinanceCategory"("userId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavingsGoal" ADD CONSTRAINT "SavingsGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavingsContribution" ADD CONSTRAINT "SavingsContribution_userId_goalId_fkey" FOREIGN KEY ("userId", "goalId") REFERENCES "SavingsGoal"("userId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_categoryId_fkey" FOREIGN KEY ("userId", "categoryId") REFERENCES "FinanceCategory"("userId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Transaction" ADD CHECK (amount > 0);
ALTER TABLE "Budget" ADD CHECK ("limit" > 0 AND EXTRACT(DAY FROM month) = 1);
ALTER TABLE "SavingsGoal" ADD CHECK (target > 0);
ALTER TABLE "SavingsContribution" ADD CHECK (amount > 0);
ALTER TABLE "Subscription" ADD CHECK (amount > 0 AND "billingAnchor" BETWEEN 1 AND 31);
