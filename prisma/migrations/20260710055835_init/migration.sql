-- CreateTable
CREATE TABLE "InvestmentDecision" (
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
