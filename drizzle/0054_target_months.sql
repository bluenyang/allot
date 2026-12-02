ALTER TABLE "allocation_target" ADD COLUMN "from_ym" text;--> statement-breakpoint
ALTER TABLE "allocation_target" ADD COLUMN "stop_ym" text;--> statement-breakpoint
ALTER TABLE "allocation_target" ADD CONSTRAINT "allocation_target_from_ym" CHECK ("allocation_target"."from_ym" is null or "allocation_target"."from_ym" ~ '^[0-9]{4}-[0-9]{2}$');--> statement-breakpoint
ALTER TABLE "allocation_target" ADD CONSTRAINT "allocation_target_stop_ym" CHECK ("allocation_target"."stop_ym" is null or "allocation_target"."stop_ym" ~ '^[0-9]{4}-[0-9]{2}$');