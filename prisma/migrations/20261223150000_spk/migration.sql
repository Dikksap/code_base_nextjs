-- CreateTable
CREATE TABLE "spk_template" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "number_format" TEXT NOT NULL,
    "opening" TEXT NOT NULL DEFAULT '',
    "instructions" TEXT NOT NULL DEFAULT '',
    "signers" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "spk_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spk" (
    "id" SERIAL NOT NULL,
    "number" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "stage" TEXT NOT NULL,
    "target" INTEGER NOT NULL,
    "operators" TEXT[],
    "note" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "opening" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "signers" TEXT[],
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "spk_number_key" ON "spk"("number");

-- CreateIndex
CREATE INDEX "spk_stage_date_idx" ON "spk"("stage", "date");

