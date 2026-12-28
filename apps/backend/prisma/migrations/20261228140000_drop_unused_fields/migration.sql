-- Nothing reads or writes these. Stop instead of deleting if a database holds data in them.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "TimerSettings")
    OR EXISTS (SELECT 1 FROM "Reminder")
    OR EXISTS (SELECT 1 FROM "AgentRun" WHERE "toolCalls" IS NOT NULL)
    OR EXISTS (SELECT 1 FROM "AgentTemplate" WHERE "configSchema" IS NOT NULL)
  THEN
    RAISE EXCEPTION 'Unused fields hold data; check it before dropping them.';
  END IF;
END $$;

DROP TABLE "TimerSettings";
DROP TABLE "Reminder";
ALTER TABLE "AgentRun" DROP COLUMN "toolCalls";
ALTER TABLE "AgentTemplate" DROP COLUMN "configSchema";
