CREATE TABLE "outgo_card" (
	"user_id" text NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "outgo_card_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"source_account_id" text,
	"source_income" text,
	"deposit_account_id" text,
	CONSTRAINT "outgo_card_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "outgo_card_kind" CHECK ("outgo_card"."kind" in ('regular', 'general', 'deposit')),
	CONSTRAINT "outgo_card_icon_len" CHECK ("outgo_card"."icon" is null or char_length("outgo_card"."icon") between 1 and 40),
	CONSTRAINT "outgo_card_one_source" CHECK (("outgo_card"."source_account_id" is null) <> ("outgo_card"."source_income" is null)),
	CONSTRAINT "outgo_card_deposit" CHECK (("outgo_card"."kind" = 'deposit') = ("outgo_card"."deposit_account_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "outgo_card" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "outgo_card_item" (
	"user_id" text NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "outgo_card_item_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"card_id" text NOT NULL,
	"item_type" text NOT NULL,
	"item_id" text NOT NULL,
	CONSTRAINT "outgo_card_item_one_card" UNIQUE("user_id","item_type","item_id"),
	CONSTRAINT "outgo_card_item_type" CHECK ("outgo_card_item"."item_type" in ('subscription', 'living', 'spending', 'card'))
);
--> statement-breakpoint
ALTER TABLE "outgo_card_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "outgo_card" ADD CONSTRAINT "outgo_card_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outgo_card" ADD CONSTRAINT "outgo_card_source_fk" FOREIGN KEY ("user_id","source_account_id") REFERENCES "public"."bank_account"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outgo_card" ADD CONSTRAINT "outgo_card_deposit_fk" FOREIGN KEY ("user_id","deposit_account_id") REFERENCES "public"."bank_account"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outgo_card_item" ADD CONSTRAINT "outgo_card_item_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outgo_card_item" ADD CONSTRAINT "outgo_card_item_card_fk" FOREIGN KEY ("user_id","card_id") REFERENCES "public"."outgo_card"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "allot_owner" ON "outgo_card" AS PERMISSIVE FOR ALL TO public USING ("outgo_card"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("outgo_card"."user_id" = current_setting('app.user_id', true));--> statement-breakpoint
CREATE POLICY "allot_owner" ON "outgo_card_item" AS PERMISSIVE FOR ALL TO public USING ("outgo_card_item"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("outgo_card_item"."user_id" = current_setting('app.user_id', true));