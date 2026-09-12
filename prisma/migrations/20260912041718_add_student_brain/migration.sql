-- CreateTable
CREATE TABLE "StudentProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "anonymousId" TEXT,
    "currentGoal" TEXT,
    "currentFocus" TEXT,
    "educationLevel" TEXT,
    "learningStyle" TEXT,
    "preferredExplanationStyle" TEXT,
    "preferredDifficulty" TEXT,
    "dailyStudyMinutes" INTEGER,
    "profileSummary" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StudentProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "KnowledgePoint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "subject" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "parentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "KnowledgePoint_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "KnowledgePoint" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "KnowledgeMastery" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "knowledgePointId" TEXT NOT NULL,
    "masteryScore" INTEGER NOT NULL DEFAULT 0,
    "confidence" REAL NOT NULL DEFAULT 0,
    "exposureCount" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "incorrectCount" INTEGER NOT NULL DEFAULT 0,
    "lastStudiedAt" DATETIME,
    "lastEvaluatedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "KnowledgeMastery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "KnowledgeMastery_knowledgePointId_fkey" FOREIGN KEY ("knowledgePointId") REFERENCES "KnowledgePoint" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StudentMemory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'observation',
    "content" TEXT NOT NULL,
    "contentKey" TEXT NOT NULL,
    "importance" INTEGER NOT NULL DEFAULT 5,
    "confidence" REAL NOT NULL DEFAULT 0.6,
    "source" TEXT,
    "sourceId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StudentMemory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MistakeRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "courseId" TEXT,
    "subject" TEXT,
    "knowledgePointId" TEXT,
    "question" TEXT NOT NULL,
    "userAnswer" TEXT,
    "correctAnswer" TEXT,
    "analysis" TEXT,
    "mistakeType" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MistakeRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MistakeRecord_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MistakeRecord_knowledgePointId_fkey" FOREIGN KEY ("knowledgePointId") REFERENCES "KnowledgePoint" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_userId_key" ON "StudentProfile"("userId");

-- CreateIndex
CREATE INDEX "StudentProfile_anonymousId_idx" ON "StudentProfile"("anonymousId");

-- CreateIndex
CREATE INDEX "KnowledgePoint_subject_idx" ON "KnowledgePoint"("subject");

-- CreateIndex
CREATE INDEX "KnowledgePoint_parentId_idx" ON "KnowledgePoint"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgePoint_subject_name_key" ON "KnowledgePoint"("subject", "name");

-- CreateIndex
CREATE INDEX "KnowledgeMastery_userId_idx" ON "KnowledgeMastery"("userId");

-- CreateIndex
CREATE INDEX "KnowledgeMastery_knowledgePointId_idx" ON "KnowledgeMastery"("knowledgePointId");

-- CreateIndex
CREATE INDEX "KnowledgeMastery_userId_masteryScore_idx" ON "KnowledgeMastery"("userId", "masteryScore");

-- CreateIndex
CREATE INDEX "KnowledgeMastery_userId_lastStudiedAt_idx" ON "KnowledgeMastery"("userId", "lastStudiedAt");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeMastery_userId_knowledgePointId_key" ON "KnowledgeMastery"("userId", "knowledgePointId");

-- CreateIndex
CREATE INDEX "StudentMemory_userId_active_importance_idx" ON "StudentMemory"("userId", "active", "importance");

-- CreateIndex
CREATE INDEX "StudentMemory_userId_type_idx" ON "StudentMemory"("userId", "type");

-- CreateIndex
CREATE INDEX "StudentMemory_userId_updatedAt_idx" ON "StudentMemory"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentMemory_userId_contentKey_key" ON "StudentMemory"("userId", "contentKey");

-- CreateIndex
CREATE INDEX "MistakeRecord_userId_createdAt_idx" ON "MistakeRecord"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MistakeRecord_userId_resolved_idx" ON "MistakeRecord"("userId", "resolved");

-- CreateIndex
CREATE INDEX "MistakeRecord_courseId_idx" ON "MistakeRecord"("courseId");

-- CreateIndex
CREATE INDEX "MistakeRecord_knowledgePointId_idx" ON "MistakeRecord"("knowledgePointId");
