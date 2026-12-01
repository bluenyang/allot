-- Spec 019 S-30 (W-19; the user's rule, 2026-12-01: "이거 같은 통장으로 입출금은 안되게 해봐."): no target sends to the
-- account the salary comes into. A target linked to the user's pay account (settings.pay_account_id) is unlinked. For a
-- fixed target and the remainder target the two mean the same — money kept in the pay account — so their numbers stay;
-- a 나가는 만큼 target that carried the pay account no longer sends what leaves it (the spec's adjustment record lists it).
-- The change log's rows of the table are read in the same shape (as 0058 did): a logged target row that names that
-- account names none, so a change set logged before this upgrade still compares with the row and reverts, and a revert
-- never writes the link back. Row-level security is forced on the tables, so each user's rows are read and written as
-- that user (app.user_id), as the API does and as 0045 and 0058 did. A link left over stops the migration.
DO $$
DECLARE
  u record;
  pay text;
  left_over integer;
BEGIN
  FOR u IN SELECT "id" FROM "user" LOOP
    PERFORM set_config('app.user_id', u."id", true);
    SELECT s."pay_account_id" INTO pay FROM "settings" s WHERE s."user_id" = u."id";
    CONTINUE WHEN pay IS NULL;
    UPDATE "allocation_target" SET "account_id" = NULL
    WHERE "user_id" = u."id" AND "account_id" = pay;
    UPDATE "change_log" c
    SET "before" = CASE WHEN c."before"->>'accountId' = pay THEN jsonb_set(c."before", '{accountId}', 'null'::jsonb) ELSE c."before" END,
        "after" = CASE WHEN c."after"->>'accountId' = pay THEN jsonb_set(c."after", '{accountId}', 'null'::jsonb) ELSE c."after" END
    WHERE c."user_id" = u."id" AND c."table_name" = 'allocation_target'
      AND (c."before"->>'accountId' = pay OR c."after"->>'accountId' = pay);
    SELECT count(*) INTO left_over FROM "allocation_target" t WHERE t."user_id" = u."id" AND t."account_id" = pay;
    IF left_over > 0 THEN
      RAISE EXCEPTION 'target_off_pay_account: % target(s) of one user are still on the pay account', left_over;
    END IF;
  END LOOP;
  PERFORM set_config('app.user_id', '', true);
END $$;
