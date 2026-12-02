CREATE TABLE "actual_amount" (
	"user_id" text NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "actual_amount_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"subject" text NOT NULL,
	"sub_id" text,
	"spending_id" text,
	"round_no" smallint,
	"ym" text,
	"amount" integer NOT NULL,
	"date" date,
	"source" text DEFAULT 'manual' NOT NULL,
	"note" text,
	CONSTRAINT "actual_amount_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "actual_amount_subject" CHECK ("actual_amount"."subject" in ('sub', 'spend', 'round')),
	CONSTRAINT "actual_amount_source" CHECK ("actual_amount"."source" in ('receipt', 'manual', 'agent')),
	CONSTRAINT "actual_amount_amount_nonneg" CHECK ("actual_amount"."amount" >= 0),
	CONSTRAINT "actual_amount_shape" CHECK (("actual_amount"."subject" = 'sub' and "actual_amount"."sub_id" is not null and "actual_amount"."ym" is not null and "actual_amount"."spending_id" is null and "actual_amount"."round_no" is null)
    or ("actual_amount"."subject" = 'spend' and "actual_amount"."spending_id" is not null and "actual_amount"."sub_id" is null and "actual_amount"."round_no" is null and "actual_amount"."ym" is null)
    or ("actual_amount"."subject" = 'round' and "actual_amount"."spending_id" is not null and "actual_amount"."round_no" is not null and "actual_amount"."sub_id" is null and "actual_amount"."ym" is null))
);
--> statement-breakpoint
ALTER TABLE "actual_amount" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "income_receipt" ADD COLUMN "source" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "actual_amount" ADD CONSTRAINT "actual_amount_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "actual_amount" ADD CONSTRAINT "actual_amount_sub_fk" FOREIGN KEY ("user_id","sub_id") REFERENCES "public"."subscription"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "actual_amount" ADD CONSTRAINT "actual_amount_spending_fk" FOREIGN KEY ("user_id","spending_id") REFERENCES "public"."spending"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "actual_amount_sub_key" ON "actual_amount" USING btree ("user_id","sub_id","ym") WHERE "actual_amount"."subject" = 'sub';--> statement-breakpoint
CREATE UNIQUE INDEX "actual_amount_spend_key" ON "actual_amount" USING btree ("user_id","spending_id") WHERE "actual_amount"."subject" = 'spend';--> statement-breakpoint
CREATE UNIQUE INDEX "actual_amount_round_key" ON "actual_amount" USING btree ("user_id","spending_id","round_no") WHERE "actual_amount"."subject" = 'round';--> statement-breakpoint
ALTER TABLE "income_receipt" ADD CONSTRAINT "income_receipt_source" CHECK ("income_receipt"."source" in ('receipt', 'manual', 'agent'));--> statement-breakpoint
CREATE POLICY "allot_owner" ON "actual_amount" AS PERMISSIVE FOR ALL TO public USING ("actual_amount"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("actual_amount"."user_id" = current_setting('app.user_id', true));