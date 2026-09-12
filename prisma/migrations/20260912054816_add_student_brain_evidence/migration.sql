-- CreateTable
CREATE TABLE "StudentBrainEvidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "knowledgePointId" TEXT,
    "result" TEXT NOT NULL,
    "processedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudentBrainEvidence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentBrainEvidence_knowledgePointId_fkey" FOREIGN KEY ("knowledgePointId") REFERENCES "KnowledgePoint" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "StudentBrainEvidence_userId_processedAt_idx" ON "StudentBrainEvidence"("userId", "processedAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentBrainEvidence_userId_source_sourceId_key" ON "StudentBrainEvidence"("userId", "source", "sourceId");
