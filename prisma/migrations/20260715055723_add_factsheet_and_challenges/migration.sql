-- CreateTable
CREATE TABLE "Challenge" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "decisionId" TEXT NOT NULL,
    "objection" TEXT NOT NULL,
    "revisedDecision" TEXT NOT NULL,
    "revisedThesis" TEXT NOT NULL,
    "revisedConfidence" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Challenge_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "InvestmentDecision" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_InvestmentDecision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "companyName" TEXT NOT NULL,
    "ticker" TEXT,
    "decision" TEXT NOT NULL,
    "confidence" INTEGER NOT NULL,
    "thesis" TEXT NOT NULL,
    "bullCase" TEXT NOT NULL,
    "bearCase" TEXT NOT NULL,
    "riskFlags" TEXT NOT NULL,
    "catalysts" TEXT NOT NULL,
    "sources" TEXT NOT NULL,
    "factSheet" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_InvestmentDecision" ("bearCase", "bullCase", "catalysts", "companyName", "confidence", "createdAt", "decision", "id", "riskFlags", "sources", "thesis", "ticker") SELECT "bearCase", "bullCase", "catalysts", "companyName", "confidence", "createdAt", "decision", "id", "riskFlags", "sources", "thesis", "ticker" FROM "InvestmentDecision";
DROP TABLE "InvestmentDecision";
ALTER TABLE "new_InvestmentDecision" RENAME TO "InvestmentDecision";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
