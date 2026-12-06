-- Spec 023 R-3 (the user, 2026-12-05: "통장을 왜 여러개로 쓰는거야 데이터 원천이 하나인데."): every account gets the one
-- value of what it is for, `use`, that every screen reads. An account in the Savings or Investment menu (group saving or
-- invest) takes that group. Any other takes the kind the money flow showed for it up to now: the label of the first target
-- (the user's order) that sends to it, a target that is not Savings or Investment first (living -> living, subscriptions
-- -> subs, saving, invest; fixed and the 여유 전부 target -> other); with no target it is other. No figure moves: the
-- Savings and Investment items are the accounts of that group, as before. An account with no group was no item, so the
-- monthly amount, ratio and phase amounts it may still hold counted nowhere (the API took `group: null` without an amount
-- and kept the stored one); when its targets make it a Savings or Investment item they would start to count, so they go
-- back to none (amount 0, ratio null, no phase amounts) and every figure stays as it was (review PR #81 R-1). Its logged
-- rows are left as they are (as 0064 did): a change set that logged one of those amounts reverts no more.
-- The change log's rows of the table are read in the same shape (as 0058 and 0059 did): a logged account row's `group`
-- becomes `use` (saving or invest as it was; else the account's `use` now when that is not saving or invest, else other),
-- so a change set logged before this upgrade still compares with the row and reverts, and a revert writes `use`.
-- Per user under forced row-level security as that user (app.user_id), as 0059 and 0064 did. Running it again changes
-- nothing. An account left with a `use` that disagrees with its group, or a new item left with an amount, stops it.
DO $$
DECLARE
  u record;
  left_over integer;
BEGIN
  FOR u IN SELECT "id" FROM "user" LOOP
    PERFORM set_config('app.user_id', u."id", true);
    UPDATE "bank_account" a SET "use" = CASE
      WHEN a."group" IN ('saving', 'invest') THEN a."group"
      ELSE COALESCE((
        SELECT CASE x."kind" WHEN 'living' THEN 'living' WHEN 'subscriptions' THEN 'subs' WHEN 'saving' THEN 'saving' WHEN 'invest' THEN 'invest' ELSE 'other' END
        FROM "allocation_target" x
        WHERE x."user_id" = u."id" AND x."account_id" = a."id"
        ORDER BY (x."kind" IN ('saving', 'invest')), x."seq"
        LIMIT 1), 'other')
    END
    WHERE a."user_id" = u."id";
    UPDATE "bank_account" a SET "amount" = 0, "ratio" = NULL
    WHERE a."user_id" = u."id" AND a."group" IS NULL AND a."use" IN ('saving', 'invest')
      AND (a."amount" <> 0 OR a."ratio" IS NOT NULL);
    DELETE FROM "account_phase_amount" p USING "bank_account" a
    WHERE p."user_id" = u."id" AND a."user_id" = u."id" AND a."id" = p."account_id"
      AND a."group" IS NULL AND a."use" IN ('saving', 'invest');
    UPDATE "change_log" c
    SET "before" = CASE WHEN c."before" ? 'group' THEN (c."before" - 'group') || jsonb_build_object('use', CASE
          WHEN c."before"->>'group' IN ('saving', 'invest') THEN c."before"->>'group'
          ELSE COALESCE((SELECT a."use" FROM "bank_account" a WHERE a."user_id" = u."id" AND a."id" = c."row_key"->>'id' AND a."use" NOT IN ('saving', 'invest')), 'other')
        END) ELSE c."before" END,
        "after" = CASE WHEN c."after" ? 'group' THEN (c."after" - 'group') || jsonb_build_object('use', CASE
          WHEN c."after"->>'group' IN ('saving', 'invest') THEN c."after"->>'group'
          ELSE COALESCE((SELECT a."use" FROM "bank_account" a WHERE a."user_id" = u."id" AND a."id" = c."row_key"->>'id' AND a."use" NOT IN ('saving', 'invest')), 'other')
        END) ELSE c."after" END
    WHERE c."user_id" = u."id" AND c."table_name" = 'bank_account' AND (c."before" ? 'group' OR c."after" ? 'group');
    SELECT count(*) INTO left_over FROM "bank_account" a
    WHERE a."user_id" = u."id" AND a."group" IS NOT NULL AND a."use" <> a."group";
    IF left_over > 0 THEN
      RAISE EXCEPTION 'account_use_from_group: % account(s) of one user have a use other than their group', left_over;
    END IF;
    SELECT count(*) INTO left_over FROM "bank_account" a
    WHERE a."user_id" = u."id" AND a."group" IS NULL AND a."use" IN ('saving', 'invest')
      AND (a."amount" <> 0 OR a."ratio" IS NOT NULL OR EXISTS (
        SELECT 1 FROM "account_phase_amount" p WHERE p."user_id" = u."id" AND p."account_id" = a."id"));
    IF left_over > 0 THEN
      RAISE EXCEPTION 'account_use_from_group: % new Savings or Investment item(s) of one user still hold an amount', left_over;
    END IF;
  END LOOP;
  PERFORM set_config('app.user_id', '', true);
END $$;
