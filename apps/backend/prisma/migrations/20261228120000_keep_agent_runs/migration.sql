-- Run history is the usage record, so it must outlive the agent it came from.
ALTER TABLE "AgentRun" DROP CONSTRAINT "AgentRun_agentId_fkey";
ALTER TABLE "AgentRun" ALTER COLUMN "agentId" DROP NOT NULL;
ALTER TABLE "AgentRun" ADD CONSTRAINT "AgentRun_agentId_fkey"
  FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
