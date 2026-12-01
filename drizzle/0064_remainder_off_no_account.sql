-- Spec 019 S-34 (W-20 rc2-15b, the PM's decision on the user's model "수입통장을 지정 안 하면 수입의 여유는 수입이 들어가는
-- 통장에 자동 남김"): a 여유 전부 (remainder) target with no account is the left over staying where the incomes come in —
-- which is what the left over does with no such target. Every target sends to an account now (S-34), so these targets go;
-- the left over and every balance stay as they were (the left over stays in the pay account either way), and so do the
-- 여유 나누기 split's amounts: the split is the user's setting and applies with or without a 여유 전부 target (rc2-15c,
-- review rc2-r10 F-1). One figure moves: with no split rows, the unallocated figure (MCP unallocatedKrw, 현황's pay
-- account line) was 0 while the target took the left over and is the left over after it (it stays in the pay account).
-- Per user under forced row-level security as that user (app.user_id), as 0059 and 0063 did. Its logged rows are left as
-- they are: a change set that touched it reverts no more ('changed later'). Running it again changes nothing.
DO $$
DECLARE
  u record;
  left_over integer;
BEGIN
  FOR u IN SELECT "id" FROM "user" LOOP
    PERFORM set_config('app.user_id', u."id", true);
    DELETE FROM "month_adjust" m WHERE m."user_id" = u."id"
      AND m."target_id" IN (SELECT x."id" FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."kind" = 'remainder' AND x."account_id" IS NULL);
    DELETE FROM "phase_amount" pa WHERE pa."user_id" = u."id"
      AND pa."target_id" IN (SELECT x."id" FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."kind" = 'remainder' AND x."account_id" IS NULL);
    DELETE FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."kind" = 'remainder' AND x."account_id" IS NULL;
    SELECT count(*) INTO left_over FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."kind" = 'remainder' AND x."account_id" IS NULL;
    IF left_over > 0 THEN
      RAISE EXCEPTION 'remainder_off_no_account: % remainder target(s) of one user have no account', left_over;
    END IF;
  END LOOP;
  PERFORM set_config('app.user_id', '', true);
END $$;
