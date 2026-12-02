ALTER TABLE "allocation_target" DROP CONSTRAINT "allocation_target_amount_mode";--> statement-breakpoint
ALTER TABLE "allocation_target" DROP COLUMN "sends_card_bills";--> statement-breakpoint
ALTER TABLE "allocation_target" DROP COLUMN "sends_transfers";--> statement-breakpoint
ALTER TABLE "allocation_target" ADD CONSTRAINT "allocation_target_amount_mode" CHECK ("allocation_target"."amount_mode" in ('amount', 'outgo', 'remainder'));