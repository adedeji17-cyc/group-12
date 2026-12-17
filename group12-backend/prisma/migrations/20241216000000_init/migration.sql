-- CreateEnum
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'LECTURER', 'ADMIN', 'TECHNOLOGIST', 'STUDENT');
CREATE TYPE "EquipmentStatus" AS ENUM ('AVAILABLE', 'UNDER_REPAIR', 'UNAVAILABLE', 'OUT_OF_SERVICE');
CREATE TYPE "EquipmentCondition" AS ENUM ('GOOD', 'DAMAGED', 'MISSING_PARTS');
CREATE TYPE "Restriction" AS ENUM ('NONE', 'LECTURER_ONLY', 'SUPERVISED');
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COLLECTED', 'RETURN_PENDING', 'RETURNED');
CREATE TYPE "FaultStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
CREATE TYPE "FaultSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "FaultSource" AS ENUM ('USER', 'INSPECTION', 'SYSTEM');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "matric" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "password_hash" TEXT NOT NULL,
    "must_change_password" BOOLEAN NOT NULL DEFAULT true,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "show_on_team" BOOLEAN NOT NULL DEFAULT false,
    "team_order" INTEGER NOT NULL DEFAULT 0,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "suspended_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_agent" TEXT,
    "ip" TEXT,
    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "login_attempts" (
    "id" TEXT NOT NULL,
    "matric" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "recovery_codes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recovery_codes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "laboratories" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL DEFAULT '',
    "in_charge" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "laboratories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "equipment" (
    "id" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT '',
    "laboratory_id" TEXT,
    "description" TEXT NOT NULL DEFAULT '',
    "serial" TEXT NOT NULL DEFAULT '',
    "bench" TEXT NOT NULL DEFAULT '',
    "status" "EquipmentStatus" NOT NULL DEFAULT 'AVAILABLE',
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'GOOD',
    "restriction" "Restriction" NOT NULL DEFAULT 'NONE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "equipment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "time_slots" (
    "id" TEXT NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "time_slots_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "slot_ids" TEXT[],
    "purpose" TEXT NOT NULL,
    "supervisor" TEXT NOT NULL DEFAULT '',
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "self_service" BOOLEAN NOT NULL DEFAULT false,
    "decided_by" TEXT,
    "decided_at" TIMESTAMP(3),
    "decision_note" TEXT NOT NULL DEFAULT '',
    "collected_at" TIMESTAMP(3),
    "collected_by" TEXT,
    "returned_at" TIMESTAMP(3),
    "inspection" JSONB,
    "penalty" JSONB,
    "overdue_penalty" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "equipment_returns" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "returned_at" TIMESTAMP(3) NOT NULL,
    "received_by" TEXT NOT NULL,
    "condition" "EquipmentCondition" NOT NULL,
    "remarks" TEXT NOT NULL DEFAULT '',
    "fault_id" TEXT,
    CONSTRAINT "equipment_returns_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "fault_reports" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "FaultSeverity" NOT NULL DEFAULT 'MEDIUM',
    "reported_by" TEXT NOT NULL,
    "date_reported" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "FaultStatus" NOT NULL DEFAULT 'OPEN',
    "remarks" JSONB NOT NULL DEFAULT '[]',
    "resolution" JSONB,
    "booking_id" TEXT,
    "source" "FaultSource" NOT NULL DEFAULT 'USER',
    CONSTRAINT "fault_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT NOT NULL DEFAULT '',
    "read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" TEXT,
    "actor_name" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL DEFAULT '',
    "detail" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "application_settings" (
    "id" INTEGER NOT NULL,
    "project_name" TEXT NOT NULL DEFAULT 'Group 12 Project Portal',
    "lecturer_in_charge_id" TEXT,
    "max_active_bookings" INTEGER NOT NULL DEFAULT 3,
    "max_advance_days" INTEGER NOT NULL DEFAULT 14,
    "max_slots_per_booking" INTEGER NOT NULL DEFAULT 4,
    "grace_minutes" INTEGER NOT NULL DEFAULT 30,
    "damage_penalty_days" INTEGER NOT NULL DEFAULT 7,
    "overdue_penalty_days" INTEGER NOT NULL DEFAULT 3,
    "strict_collection_date" BOOLEAN NOT NULL DEFAULT false,
    "lab_days" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "application_settings_pkey" PRIMARY KEY ("id")
);

-- Indexes & constraints
CREATE UNIQUE INDEX "users_matric_key" ON "users"("matric");
CREATE INDEX "users_matric_idx" ON "users"("matric");
CREATE INDEX "users_role_idx" ON "users"("role");
CREATE INDEX "users_active_idx" ON "users"("active");

CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");
CREATE INDEX "sessions_token_idx" ON "sessions"("token");
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

CREATE UNIQUE INDEX "login_attempts_matric_key" ON "login_attempts"("matric");
CREATE INDEX "recovery_codes_user_id_idx" ON "recovery_codes"("user_id");

CREATE UNIQUE INDEX "laboratories_code_key" ON "laboratories"("code");
CREATE UNIQUE INDEX "equipment_tag_key" ON "equipment"("tag");
CREATE INDEX "equipment_status_idx" ON "equipment"("status");
CREATE INDEX "equipment_laboratory_id_idx" ON "equipment"("laboratory_id");

CREATE UNIQUE INDEX "bookings_ref_key" ON "bookings"("ref");
CREATE INDEX "bookings_equipment_id_date_idx" ON "bookings"("equipment_id", "date");
CREATE INDEX "bookings_user_id_idx" ON "bookings"("user_id");
CREATE INDEX "bookings_status_idx" ON "bookings"("status");
CREATE INDEX "bookings_date_idx" ON "bookings"("date");

CREATE UNIQUE INDEX "fault_reports_ref_key" ON "fault_reports"("ref");
CREATE INDEX "fault_reports_equipment_id_idx" ON "fault_reports"("equipment_id");
CREATE INDEX "fault_reports_status_idx" ON "fault_reports"("status");
CREATE INDEX "fault_reports_reported_by_idx" ON "fault_reports"("reported_by");

CREATE INDEX "notifications_user_id_read_idx" ON "notifications"("user_id", "read");
CREATE INDEX "audit_logs_at_idx" ON "audit_logs"("at");
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- Foreign keys
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_laboratory_id_fkey" FOREIGN KEY ("laboratory_id") REFERENCES "laboratories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_collected_by_fkey" FOREIGN KEY ("collected_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "equipment_returns" ADD CONSTRAINT "equipment_returns_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fault_reports" ADD CONSTRAINT "fault_reports_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fault_reports" ADD CONSTRAINT "fault_reports_reported_by_fkey" FOREIGN KEY ("reported_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "fault_reports" ADD CONSTRAINT "fault_reports_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
