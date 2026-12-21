-- CreateEnum
CREATE TYPE "DayType" AS ENUM ('HARI_PENUH', 'SABTU', 'LAINNYA');

-- AlterTable
ALTER TABLE "downtime" ADD COLUMN     "code" TEXT,
ADD COLUMN     "end_time" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "machine" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "start_time" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "production_order" ADD COLUMN     "deadline" DATE,
ADD COLUMN     "priority" INTEGER;

-- CreateTable
CREATE TABLE "schedule_setting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "start_date" DATE NOT NULL,
    "buffer_workdays" DOUBLE PRECISION NOT NULL,
    "handoff_workdays" DOUBLE PRECISION NOT NULL,
    "dry_after_basecoat" DOUBLE PRECISION NOT NULL,
    "dry_after_topcoat" DOUBLE PRECISION NOT NULL,
    "color_change_minutes" DOUBLE PRECISION NOT NULL,
    "work_hours_per_day" DOUBLE PRECISION NOT NULL,
    "overall_yield" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "schedule_setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "division_capacity" (
    "key" TEXT NOT NULL,
    "legacy_capacity" DOUBLE PRECISION NOT NULL,
    "workers" DOUBLE PRECISION,
    "minutes_per_unit" DOUBLE PRECISION,
    "loss_minutes_per_day" DOUBLE PRECISION,
    "reject_pct" DOUBLE PRECISION,
    "wait_hours" DOUBLE PRECISION,
    "known_capacity" DOUBLE PRECISION,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "division_capacity_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "capacity_form_setting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "use_form" BOOLEAN NOT NULL,
    "effective_hours" DOUBLE PRECISION,
    "changeover_minutes" DOUBLE PRECISION,

    CONSTRAINT "capacity_form_setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holiday" (
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "holiday_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "daily_capacity_log" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "division" TEXT NOT NULL,
    "day_type" "DayType" NOT NULL,
    "processed" INTEGER NOT NULL,
    "ok" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "daily_capacity_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "variance_note" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "stage" TEXT NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "variance_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "daily_capacity_log_date_division_key" ON "daily_capacity_log"("date", "division");

-- CreateIndex
CREATE UNIQUE INDEX "variance_note_date_stage_reason_key" ON "variance_note"("date", "stage", "reason");

-- CreateIndex
CREATE UNIQUE INDEX "downtime_code_key" ON "downtime"("code");

