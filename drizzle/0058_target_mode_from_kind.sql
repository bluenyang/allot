-- Spec 019 S-25, S-26, S-29 (W-18): a target's kind is only its label; how its amount is found is amount_mode. Each
-- target gets the mode its kind meant up to here, so no number moves for a target whose account pays nothing but its
-- own items: living and subscriptions → 'outgo' (나가는 만큼), the remainder → 'remainder' (여유 전부), Savings and
-- Investment → 'amount' (their items' sum, as before), a fixed target keeps its own ('amount', or 'outgo' it chose).
-- The change log's rows of the table are read in the same shape (as 0045 did for the settings' rule): each logged row
-- gets the mode of its kind the same way, and the two columns 0057 dropped (sends_card_bills, sends_transfers) leave it,
-- so a change set logged before this upgrade still compares with the row and reverts (a revert writes the logged
-- columns). Row-level security is forced on both tables, so each user's rows are read and written as that user
-- (app.user_id), as the API does and as 0045 did. A target of a kind left with another mode stops the migration.
DO $$
DECLARE
  u record;
  left_over integer;
BEGIN
  FOR u IN SELECT "id" FROM "user" LOOP
    PERFORM set_config('app.user_id', u."id", true);
    UPDATE "allocation_target" SET "amount_mode" = 'outgo'
    WHERE "user_id" = u."id" AND "kind" IN ('living', 'subscriptions');
    UPDATE "allocation_target" SET "amount_mode" = 'remainder'
    WHERE "user_id" = u."id" AND "kind" = 'remainder';
    UPDATE "allocation_target" SET "amount_mode" = 'amount'
    WHERE "user_id" = u."id" AND "kind" IN ('saving', 'invest');
    UPDATE "change_log" c
    SET "before" = CASE WHEN c."before" ? 'kind' THEN jsonb_set(c."before" - 'sendsCardBills' - 'sendsTransfers', '{amountMode}', to_jsonb(
          CASE c."before"->>'kind'
            WHEN 'living' THEN 'outgo' WHEN 'subscriptions' THEN 'outgo' WHEN 'remainder' THEN 'remainder'
            WHEN 'fixed' THEN coalesce(c."before"->>'amountMode', 'amount') ELSE 'amount' END)) ELSE c."before" END,
        "after" = CASE WHEN c."after" ? 'kind' THEN jsonb_set(c."after" - 'sendsCardBills' - 'sendsTransfers', '{amountMode}', to_jsonb(
          CASE c."after"->>'kind'
            WHEN 'living' THEN 'outgo' WHEN 'subscriptions' THEN 'outgo' WHEN 'remainder' THEN 'remainder'
            WHEN 'fixed' THEN coalesce(c."after"->>'amountMode', 'amount') ELSE 'amount' END)) ELSE c."after" END
    WHERE c."user_id" = u."id" AND c."table_name" = 'allocation_target';
    SELECT count(*) INTO left_over FROM "allocation_target" t
    WHERE t."user_id" = u."id" AND (
      (t."kind" IN ('living', 'subscriptions') AND t."amount_mode" <> 'outgo')
      OR (t."kind" = 'remainder' AND t."amount_mode" <> 'remainder')
      OR (t."kind" IN ('saving', 'invest') AND t."amount_mode" <> 'amount'));
    IF left_over > 0 THEN
      RAISE EXCEPTION 'target_mode_from_kind: % target(s) of one user were not moved', left_over;
    END IF;
  END LOOP;
  PERFORM set_config('app.user_id', '', true);
END $$;
