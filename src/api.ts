import { Router, Request, Response } from "express";
import { FlagManager } from "./FlagManager";
import { FlagConfig, EvaluationContext } from "./types";

export function createRouter(manager: FlagManager): Router {
  const router = Router();

  // GET /flags - List all flags
  router.get("/flags", (req: Request, res: Response) => {
    const tag = req.query.tag as string | undefined;
    const flags = manager.getAll(tag);
    res.json({
      flags,
      total: flags.length,
      storeVersion: manager.getStore().getVersion(),
    });
  });

  // GET /flags/:key - Get a specific flag
  router.get("/flags/:key", (req: Request, res: Response) => {
    const flag = manager.get(req.params.key);
    if (!flag) {
      return res.status(404).json({ error: `Flag "${req.params.key}" not found` });
    }
    res.json(flag);
  });

  // POST /flags - Create a new flag
  router.post("/flags", (req: Request, res: Response) => {
    try {
      const config: FlagConfig = req.body;
      if (!config.key || !config.name) {
        return res.status(400).json({ error: "key and name are required" });
      }
      const userId = req.headers["x-user-id"] as string | undefined;
      const flag = manager.create(config, userId);
      res.status(201).json(flag);
    } catch (err: any) {
      if (err.message?.includes("already exists")) {
        return res.status(409).json({ error: err.message });
      }
      res.status(500).json({ error: err.message });
    }
  });

  // PATCH /flags/:key - Update a flag
  router.patch("/flags/:key", (req: Request, res: Response) => {
    try {
      const userId = req.headers["x-user-id"] as string | undefined;
      const flag = manager.update(req.params.key, req.body, userId);
      res.json(flag);
    } catch (err: any) {
      if (err.message?.includes("not found")) {
        return res.status(404).json({ error: err.message });
      }
      res.status(500).json({ error: err.message });
    }
  });

  // DELETE /flags/:key - Delete a flag
  router.delete("/flags/:key", (req: Request, res: Response) => {
    const userId = req.headers["x-user-id"] as string | undefined;
    const deleted = manager.delete(req.params.key, userId);
    if (!deleted) {
      return res.status(404).json({ error: `Flag "${req.params.key}" not found` });
    }
    res.json({ deleted: true, key: req.params.key });
  });

  // POST /flags/:key/toggle - Toggle a flag
  router.post("/flags/:key/toggle", (req: Request, res: Response) => {
    try {
      const userId = req.headers["x-user-id"] as string | undefined;
      const flag = manager.toggle(req.params.key, userId);
      res.json(flag);
    } catch (err: any) {
      if (err.message?.includes("not found")) {
        return res.status(404).json({ error: err.message });
      }
      res.status(500).json({ error: err.message });
    }
  });

  // POST /flags/:key/evaluate - Evaluate a flag for a context
  router.post("/flags/:key/evaluate", (req: Request, res: Response) => {
    const context: EvaluationContext = req.body;
    const result = manager.evaluate(req.params.key, context);
    res.json(result);
  });

  // POST /evaluate - Evaluate all flags for a context
  router.post("/evaluate", (req: Request, res: Response) => {
    const context: EvaluationContext = req.body;
    const results = manager.evaluateAll(context);
    res.json({ results, evaluatedAt: new Date().toISOString() });
  });

  // GET /audit-log - Get audit log
  router.get("/audit-log", (req: Request, res: Response) => {
    const flagKey = req.query.flagKey as string | undefined;
    const limit = parseInt(req.query.limit as string) || 50;
    const log = manager.getAuditLog(flagKey, limit);
    res.json({ entries: log, total: log.length });
  });

  // POST /flags/import - Bulk import flags
  router.post("/flags/import", (req: Request, res: Response) => {
    const { flags } = req.body;
    if (!Array.isArray(flags)) {
      return res.status(400).json({ error: "flags must be an array" });
    }
    const userId = req.headers["x-user-id"] as string | undefined;
    const count = manager.importFlags(flags, userId);
    res.json({ imported: count });
  });

  // GET /flags/export - Export all flags
  router.get("/flags/export", (_req: Request, res: Response) => {
    const flags = manager.exportFlags();
    res.json({ flags, exportedAt: new Date().toISOString() });
  });

  return router;
}
