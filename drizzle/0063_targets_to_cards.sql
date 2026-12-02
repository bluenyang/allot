-- Spec 019 S-37 (W-20; the user's model of the money flow, 2026-12-01, and the answers "지출·상품으로 풀기", "자동으로 묶어
-- 둠", "그 달 들어가는 돈"): the data moves to income, allotment and outgo cards. Per user, under forced row-level security
-- as that user (app.user_id), as 0045, 0058 and 0059 did:
--  1. a target with no account in the 고정 mode (money kept in the pay account, the old 남김) becomes a living item with the
--     same amounts (its phase amounts; from its start month) in the regular outgo card of the account the salary comes
--     into (else of the salary's income card), where it leaves the money that came in — off the left over as before; the
--     target goes. One that has stopped by this month (in the user's time zone) just goes. A month adjustment or a future stop month cannot move
--     with it (the spec's adjustment record lists that).
--  2. a Savings / Investment total target becomes one 저축 / 투자 target per item account of its menu (its name), each
--     sending its item's month amount (spec 019 S-25, rc2-15b: the menu's amounts keep deciding the split); a ratio split's
--     total stays with the first, and an amount split's month adjustments are spread as the menu spread them; an
--     item that is a savings deposit or an installment saving (its kind, or a term with a maturity) gets a deposit outgo
--     card on the account the salary comes into (else on the salary's income card) too. The total target goes.
--  3. the first outgo cards, once (only for a user with none yet): per account a regular card with the subscriptions paid
--     straight from it, the living items when it is the living target's account, and the subscriptions with no way of
--     paying when it is the subscriptions target's; per credit card with a paying account a general card on that account.
-- A target with no account that is not in the 고정 mode (the remainder target, a 나가는 만큼 target) is left as it is. The
-- change log is left as it is: a change set that touched a target that goes reverts no more ('changed later').
-- Running it again changes nothing more.
DO $$
DECLARE
  u record;
  pay_id text;
  saving_split text;
  invest_split text;
  ph_id text;
  first_tgt text;
  t record;
  a record;
  p record;
  c record;
  adj record;
  en boolean;
  hub_acc text;
  had_cards boolean;
  hub_card text;
  li text;
  tgt text;
  split text;
  amt numeric;
  total numeric;
  share numeric;
  sum_amt numeric;
  given numeric;
  last_id text;
  living_acc text;
  subs_acc text;
  card_id text;
  -- this month in the user's time zone (preference.timezone; with no row, that column's default, as the app reads it —
  -- rc2-15c: no time zone written here)
  cur_ym text;
  tz text;
  tz_default text;
  tz_expr text;
  left_over integer;
BEGIN
  SELECT ic."column_default" INTO tz_expr FROM information_schema.columns ic
    WHERE ic."table_schema" = current_schema() AND ic."table_name" = 'preference' AND ic."column_name" = 'timezone';
  EXECUTE 'SELECT (' || tz_expr || ')::text' INTO tz_default;
  CREATE TEMP TABLE IF NOT EXISTS w20_item_target (account_id text, target_id text, amount numeric) ON COMMIT DROP;
  CREATE TEMP TABLE IF NOT EXISTS w20_items (item_type text, item_id text, seq bigint) ON COMMIT DROP;
  FOR u IN SELECT "id" FROM "user" LOOP
    PERFORM set_config('app.user_id', u."id", true);
    pay_id := NULL; saving_split := NULL; invest_split := NULL;
    SELECT st."pay_account_id", st."saving_split", st."invest_split" INTO pay_id, saving_split, invest_split FROM "settings" st WHERE st."user_id" = u."id";
    SELECT coalesce(pr."language", 'ko') = 'en' INTO en FROM "preference" pr WHERE pr."user_id" = u."id";
    en := coalesce(en, false);
    tz := NULL;
    SELECT pr."timezone" INTO tz FROM "preference" pr WHERE pr."user_id" = u."id";
    BEGIN
      cur_ym := to_char(now() AT TIME ZONE coalesce(tz, tz_default), 'YYYY-MM');
    EXCEPTION WHEN invalid_parameter_value THEN
      cur_ym := to_char(now() AT TIME ZONE tz_default, 'YYYY-MM'); -- a name this server does not know: the default
    END;
    hub_acc := NULL;
    IF pay_id IS NOT NULL AND EXISTS (SELECT 1 FROM "bank_account" b WHERE b."user_id" = u."id" AND b."id" = pay_id) THEN
      hub_acc := pay_id;
    END IF;
    had_cards := EXISTS (SELECT 1 FROM "outgo_card" o WHERE o."user_id" = u."id");
    -- the regular card of the account the salary comes into (else of the salary's income card), made when first needed
    hub_card := NULL;

    -- 1. 고정 targets with no account → living items in the hub's regular card
    FOR t IN SELECT * FROM "allocation_target" x
      WHERE x."user_id" = u."id" AND x."account_id" IS NULL AND x."amount_mode" = 'amount' AND x."kind" IN ('fixed', 'living', 'subscriptions')
      ORDER BY x."seq"
    LOOP
      IF t."stop_ym" IS NULL OR t."stop_ym" > cur_ym THEN
        IF hub_card IS NULL THEN
          SELECT o."id" INTO hub_card FROM "outgo_card" o WHERE o."user_id" = u."id" AND o."kind" = 'regular'
            AND ((hub_acc IS NOT NULL AND o."source_account_id" = hub_acc) OR (hub_acc IS NULL AND o."source_income" = 'salary'))
            ORDER BY o."seq" LIMIT 1;
          IF hub_card IS NULL THEN
            hub_card := gen_random_uuid()::text;
            INSERT INTO "outgo_card" ("user_id", "id", "kind", "name", "source_account_id", "source_income")
            VALUES (u."id", hub_card, 'regular',
              CASE WHEN hub_acc IS NOT NULL THEN (SELECT b."name" FROM "bank_account" b WHERE b."user_id" = u."id" AND b."id" = hub_acc) || CASE WHEN en THEN ' regular' ELSE ' 정기지출' END
                   ELSE CASE WHEN en THEN 'Salary regular' ELSE '월급 정기지출' END END,
              hub_acc, CASE WHEN hub_acc IS NULL THEN 'salary' END);
          END IF;
        END IF;
        li := gen_random_uuid()::text;
        INSERT INTO "living_item" ("user_id", "id", "name", "kind", "pay_method", "amount", "from_month", "code", "note")
        VALUES (u."id", li, t."name", '', '', 0, t."from_ym", NULL, t."note");
        INSERT INTO "living_phase_amount" ("user_id", "phase_id", "item_id", "amount")
          SELECT u."id", pa."phase_id", li, pa."amount" FROM "phase_amount" pa WHERE pa."user_id" = u."id" AND pa."target_id" = t."id";
        INSERT INTO "outgo_card_item" ("user_id", "id", "card_id", "item_type", "item_id") VALUES (u."id", gen_random_uuid()::text, hub_card, 'living', li);
      END IF;
      DELETE FROM "month_adjust" m WHERE m."user_id" = u."id" AND m."target_id" = t."id";
      DELETE FROM "phase_amount" pa WHERE pa."user_id" = u."id" AND pa."target_id" = t."id";
      DELETE FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."id" = t."id";
    END LOOP;

    -- 2. Savings / Investment totals → one 저축 / 투자 target per item account (spec 019 S-25, rc2-15b: each sends its item's
    --    month amount, so the menu's amounts keep deciding the split), and a deposit card for a deposit product. A ratio
    --    split's total (its phase amounts and month adjustments) stays with the first of them, the menu's own target; an
    --    amount split's month adjustment is spread over the items as the menu spread it, one adjustment per item's target
    --    (all of it on the first when no item sends that month, as the total got it then). A target on one of its items'
    --    accounts is one already (the calc lets it send that item and every item with no target of its own): left as it is.
    FOR t IN SELECT * FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."kind" IN ('saving', 'invest') AND NOT EXISTS (SELECT 1 FROM "bank_account" ib WHERE ib."user_id" = u."id" AND ib."id" = x."account_id" AND ib."group" = x."kind"::text) ORDER BY x."seq" LOOP
      split := CASE WHEN t."kind" = 'saving' THEN coalesce(saving_split, 'amount') ELSE coalesce(invest_split, 'ratio') END;
      DELETE FROM w20_item_target;
      first_tgt := NULL;
      FOR a IN SELECT * FROM "bank_account" b WHERE b."user_id" = u."id" AND b."group" = t."kind"::text ORDER BY b."seq" LOOP
        tgt := gen_random_uuid()::text;
        INSERT INTO "allocation_target" ("user_id", "id", "name", "kind", "note", "account_id", "amount_mode", "icon", "from_ym", "stop_ym")
        VALUES (u."id", tgt, a."name", t."kind", NULL, a."id", 'amount', a."icon", NULL, NULL);
        INSERT INTO w20_item_target VALUES (a."id", tgt, 0);
        IF first_tgt IS NULL THEN
          first_tgt := tgt;
          IF split = 'ratio' THEN
            INSERT INTO "phase_amount" ("user_id", "phase_id", "target_id", "amount")
              SELECT u."id", pa."phase_id", tgt, pa."amount" FROM "phase_amount" pa WHERE pa."user_id" = u."id" AND pa."target_id" = t."id";
          END IF;
        END IF;
        IF a."group" = 'saving' AND (
          a."kind" IN ('정기적금', '자유적금', '예금', 'Fixed savings', 'Flexible savings', 'Deposit') OR a."kind" ~ '(적금|예금)'
          OR (a."from_month" IS NOT NULL AND (a."term" ~* '^\s*[1-9][0-9]{0,3}\s*(개월|months?)\s*$' OR a."term" ~ '^\s*[0-9]{4}-(0[1-9]|1[0-2])\s*까지\s*$' OR a."term" ~* '^\s*until\s+[0-9]{4}-(0[1-9]|1[0-2])\s*$'))
        ) AND NOT EXISTS (SELECT 1 FROM "outgo_card" o WHERE o."user_id" = u."id" AND o."kind" = 'deposit' AND o."deposit_account_id" = a."id") THEN
          INSERT INTO "outgo_card" ("user_id", "id", "kind", "name", "source_account_id", "source_income", "deposit_account_id")
          VALUES (u."id", gen_random_uuid()::text, 'deposit', a."name", hub_acc, CASE WHEN hub_acc IS NULL THEN 'salary' END, a."id");
        END IF;
      END LOOP;
      FOR adj IN SELECT * FROM "month_adjust" m WHERE m."user_id" = u."id" AND m."target_id" = t."id" LOOP
        CONTINUE WHEN first_tgt IS NULL;
        IF split = 'ratio' THEN
          INSERT INTO "month_adjust" ("user_id", "id", "ym", "target_id", "amount", "reason") VALUES (u."id", gen_random_uuid()::text, adj."ym", first_tgt, adj."amount", adj."reason");
          CONTINUE;
        END IF;
        UPDATE w20_item_target w SET "amount" = 0;
        FOR a IN SELECT b.* FROM "bank_account" b WHERE b."user_id" = u."id" AND b."group" = t."kind"::text ORDER BY b."seq" LOOP
          IF (a."from_month" IS NULL OR adj."ym" >= a."from_month") AND (a."stop_from" IS NULL OR adj."ym" < a."stop_from") THEN
            ph_id := NULL;
            SELECT ph."id" INTO ph_id FROM "phase" ph WHERE ph."user_id" = u."id" AND ph."from_month" <= adj."ym" AND (ph."to_month" IS NULL OR adj."ym" <= ph."to_month") ORDER BY ph."seq" LIMIT 1;
            amt := CASE WHEN ph_id IS NULL THEN a."amount"
              ELSE coalesce((SELECT ap."amount" FROM "account_phase_amount" ap WHERE ap."user_id" = u."id" AND ap."account_id" = a."id" AND ap."phase_id" = ph_id), a."amount") END;
            UPDATE w20_item_target w SET "amount" = amt WHERE w."account_id" = a."id";
          END IF;
        END LOOP;
        SELECT coalesce(sum(w."amount"), 0) INTO sum_amt FROM w20_item_target w;
        IF sum_amt <= 0 THEN
          INSERT INTO "month_adjust" ("user_id", "id", "ym", "target_id", "amount", "reason") VALUES (u."id", gen_random_uuid()::text, adj."ym", first_tgt, adj."amount", adj."reason");
          CONTINUE;
        END IF;
        last_id := NULL;
        FOR a IN SELECT b."id" FROM "bank_account" b WHERE b."user_id" = u."id" AND b."group" = t."kind"::text ORDER BY b."seq" LOOP
          IF (SELECT w."amount" FROM w20_item_target w WHERE w."account_id" = a."id") > 0 THEN last_id := a."id"; END IF;
        END LOOP;
        given := 0;
        FOR a IN SELECT b."id" FROM "bank_account" b WHERE b."user_id" = u."id" AND b."group" = t."kind"::text ORDER BY b."seq" LOOP
          SELECT w."amount" INTO amt FROM w20_item_target w WHERE w."account_id" = a."id";
          share := CASE WHEN a."id" = last_id OR amt <= 0 THEN 0 ELSE floor(amt * adj."amount" / sum_amt) END;
          given := given + share;
          UPDATE w20_item_target w SET "amount" = share WHERE w."account_id" = a."id";
        END LOOP;
        UPDATE w20_item_target w SET "amount" = adj."amount" - given WHERE w."account_id" = last_id;
        INSERT INTO "month_adjust" ("user_id", "id", "ym", "target_id", "amount", "reason")
          SELECT u."id", gen_random_uuid()::text, adj."ym", w."target_id", w."amount"::integer, adj."reason" FROM w20_item_target w;
      END LOOP;
      DELETE FROM "month_adjust" m WHERE m."user_id" = u."id" AND m."target_id" = t."id";
      DELETE FROM "phase_amount" pa WHERE pa."user_id" = u."id" AND pa."target_id" = t."id";
      DELETE FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."id" = t."id";
    END LOOP;

    -- 3. the first outgo cards, once
    IF NOT had_cards THEN
      SELECT x."account_id" INTO living_acc FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."kind" = 'living' AND x."amount_mode" = 'outgo' AND x."account_id" IS NOT NULL LIMIT 1;
      SELECT x."account_id" INTO subs_acc FROM "allocation_target" x WHERE x."user_id" = u."id" AND x."kind" = 'subscriptions' AND x."amount_mode" = 'outgo' AND x."account_id" IS NOT NULL LIMIT 1;
      FOR a IN SELECT * FROM "bank_account" b WHERE b."user_id" = u."id" ORDER BY b."seq" LOOP
        DELETE FROM w20_items;
        INSERT INTO w20_items SELECT 'subscription', sb."id", sb."seq" FROM "subscription" sb WHERE sb."user_id" = u."id" AND sb."card_id" IS NULL AND sb."account_id" = a."id";
        IF a."id" = subs_acc THEN
          INSERT INTO w20_items SELECT 'subscription', sb."id", sb."seq" FROM "subscription" sb WHERE sb."user_id" = u."id" AND sb."card_id" IS NULL AND sb."account_id" IS NULL;
        END IF;
        IF a."id" = living_acc THEN
          INSERT INTO w20_items SELECT 'living', l."id", l."seq"::bigint + 1000000000 FROM "living_item" l WHERE l."user_id" = u."id";
        END IF;
        DELETE FROM w20_items w WHERE EXISTS (SELECT 1 FROM "outgo_card_item" oi WHERE oi."user_id" = u."id" AND oi."item_type" = w."item_type" AND oi."item_id" = w."item_id");
        CONTINUE WHEN NOT EXISTS (SELECT 1 FROM w20_items);
        card_id := NULL;
        SELECT o."id" INTO card_id FROM "outgo_card" o WHERE o."user_id" = u."id" AND o."kind" = 'regular' AND o."source_account_id" = a."id" ORDER BY o."seq" LIMIT 1;
        IF card_id IS NULL THEN
          card_id := gen_random_uuid()::text;
          INSERT INTO "outgo_card" ("user_id", "id", "kind", "name", "source_account_id")
          VALUES (u."id", card_id, 'regular', a."name" || CASE WHEN en THEN ' regular' ELSE ' 정기지출' END, a."id");
        END IF;
        INSERT INTO "outgo_card_item" ("user_id", "id", "card_id", "item_type", "item_id")
          SELECT u."id", gen_random_uuid()::text, card_id, w."item_type", w."item_id" FROM w20_items w ORDER BY w."seq"
          ON CONFLICT DO NOTHING;
      END LOOP;
      FOR c IN SELECT * FROM "card" cd WHERE cd."user_id" = u."id" AND cd."account_id" IS NOT NULL ORDER BY cd."seq" LOOP
        CONTINUE WHEN EXISTS (SELECT 1 FROM "outgo_card_item" oi WHERE oi."user_id" = u."id" AND oi."item_type" = 'card' AND oi."item_id" = c."id");
        card_id := gen_random_uuid()::text;
        INSERT INTO "outgo_card" ("user_id", "id", "kind", "name", "source_account_id") VALUES (u."id", card_id, 'general', c."name", c."account_id");
        INSERT INTO "outgo_card_item" ("user_id", "id", "card_id", "item_type", "item_id") VALUES (u."id", gen_random_uuid()::text, card_id, 'card', c."id");
      END LOOP;
    END IF;

    SELECT count(*) INTO left_over FROM "allocation_target" x
      WHERE x."user_id" = u."id" AND ((x."kind" IN ('saving', 'invest') AND NOT EXISTS (SELECT 1 FROM "bank_account" ib WHERE ib."user_id" = u."id" AND ib."id" = x."account_id" AND ib."group" = x."kind"::text)) OR (x."account_id" IS NULL AND x."amount_mode" = 'amount' AND x."kind" IN ('fixed', 'living', 'subscriptions')));
    IF left_over > 0 THEN
      RAISE EXCEPTION 'targets_to_cards: % target(s) of one user were not moved', left_over;
    END IF;
  END LOOP;
  PERFORM set_config('app.user_id', '', true);
END $$;
