-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "paidAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "BillPaymentMark" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "competence" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillPaymentMark_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillPaymentMark_accountId_competence_key" ON "BillPaymentMark"("accountId", "competence");

-- AddForeignKey
ALTER TABLE "BillPaymentMark" ADD CONSTRAINT "BillPaymentMark_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

