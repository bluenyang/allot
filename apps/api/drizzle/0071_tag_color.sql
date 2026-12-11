ALTER TABLE "bank_account" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "outgo_card" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "bank_account" ADD CONSTRAINT "bank_account_color" CHECK ("bank_account"."color" is null or "bank_account"."color" in ('rose', 'plum', 'sky', 'lime', 'yellow', 'olive', 'brown', 'slate'));--> statement-breakpoint
ALTER TABLE "outgo_card" ADD CONSTRAINT "outgo_card_color" CHECK ("outgo_card"."color" is null or "outgo_card"."color" in ('rose', 'plum', 'sky', 'lime', 'yellow', 'olive', 'brown', 'slate'));