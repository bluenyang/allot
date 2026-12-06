-- FORCE row-level security for the spec 019 S-35 tables (same rule as 0010).
ALTER TABLE "outgo_card" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "outgo_card_item" FORCE ROW LEVEL SECURITY;
