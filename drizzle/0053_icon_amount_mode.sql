ALTER TABLE "allocation_target" ADD COLUMN "amount_mode" text DEFAULT 'amount' NOT NULL;--> statement-breakpoint
ALTER TABLE "allocation_target" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "bank_account" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "allocation_target" ADD CONSTRAINT "allocation_target_amount_mode" CHECK ("allocation_target"."amount_mode" in ('amount', 'outgo'));--> statement-breakpoint
ALTER TABLE "allocation_target" ADD CONSTRAINT "allocation_target_icon_len" CHECK ("allocation_target"."icon" is null or char_length("allocation_target"."icon") between 1 and 40);--> statement-breakpoint
ALTER TABLE "bank_account" ADD CONSTRAINT "bank_account_icon_len" CHECK ("bank_account"."icon" is null or char_length("bank_account"."icon") between 1 and 40);