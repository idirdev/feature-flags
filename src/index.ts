// Core
export { FlagManager } from "./FlagManager";
export { Evaluator } from "./Evaluator";
export { Store } from "./Store";
export { FeatureFlagSDK } from "./SDK";
export { AuditLogger } from "./audit";

// API
export { createRouter } from "./api";

// Types
export type {
  Flag,
  FlagConfig,
  EvaluationContext,
  Rule,
  Condition,
  Variant,
  Rollout,
  AuditLog,
  FlagValue,
  Operator,
  EvaluationResult,
  EvaluationReason,
} from "./types";

// Quick start: create and run the server
import express from "express";
import cors from "cors";
import { createRouter } from "./api";
import { FlagManager } from "./FlagManager";

export function createServer(port: number = 3000): void {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const manager = new FlagManager();
  app.use("/api", createRouter(manager));

  app.listen(port, () => {
    console.log(`Feature flags service running on port ${port}`);
  });
}
