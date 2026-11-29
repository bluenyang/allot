CREATE TABLE "account_transfer" (
	"user_id" text NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "account_transfer_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"from_account_id" text NOT NULL,
	"to_account_id" text NOT NULL,
	"amount" integer NOT NULL,
	"day" smallint NOT NULL,
	"from_ym" text NOT NULL,
	"stop_ym" text,
	"shift" text DEFAULT 'none' NOT NULL,
	"note" text,
	CONSTRAINT "account_transfer_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "account_transfer_amount_pos" CHECK ("account_transfer"."amount" >= 1),
	CONSTRAINT "account_transfer_day" CHECK ("account_transfer"."day" between 1 and 31),
	CONSTRAINT "account_transfer_accounts" CHECK ("account_transfer"."from_account_id" <> "account_transfer"."to_account_id"),
	CONSTRAINT "account_transfer_from_ym" CHECK ("account_transfer"."from_ym" ~ '^[0-9]{4}-[0-9]{2}$'),
	CONSTRAINT "account_transfer_stop_ym" CHECK ("account_transfer"."stop_ym" is null or ("account_transfer"."stop_ym" ~ '^[0-9]{4}-[0-9]{2}$' and "account_transfer"."stop_ym" > "account_transfer"."from_ym")),
	CONSTRAINT "account_transfer_shift" CHECK ("account_transfer"."shift" in ('none', 'before', 'after'))
);
--> statement-breakpoint
ALTER TABLE "account_transfer" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_transfer" ADD CONSTRAINT "account_transfer_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_transfer" ADD CONSTRAINT "account_transfer_from_fk" FOREIGN KEY ("user_id","from_account_id") REFERENCES "public"."bank_account"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_transfer" ADD CONSTRAINT "account_transfer_to_fk" FOREIGN KEY ("user_id","to_account_id") REFERENCES "public"."bank_account"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "allot_owner" ON "account_transfer" AS PERMISSIVE FOR ALL TO public USING ("account_transfer"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("account_transfer"."user_id" = current_setting('app.user_id', true));