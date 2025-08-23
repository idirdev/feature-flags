export type FlagValue = boolean | string | number | Record<string, any>;

export type Operator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "ends_with"
  | "in"
  | "not_in"
  | "regex"
  | "semver_gt"
  | "semver_lt"
  | "semver_eq";

export interface Condition {
  attribute: string;
  operator: Operator;
  value: any;
}

export interface Rule {
  id: string;
  description?: string;
  conditions: Condition[];
  conditionLogic: "and" | "or";
  value: FlagValue;
  priority: number;
}

export interface Variant {
  key: string;
  value: FlagValue;
  weight: number;
  description?: string;
}

export interface Rollout {
  percentage: number;
  seed?: string;
  variants?: Variant[];
}

export interface FlagConfig {
  key: string;
  name: string;
  description?: string;
  tags?: string[];
  enabled: boolean;
  defaultValue: FlagValue;
  rules: Rule[];
  rollout?: Rollout;
  whitelist?: string[];
  blacklist?: string[];
  environments?: string[];
  variants?: Variant[];
}

export interface Flag extends FlagConfig {
  createdAt: string;
  updatedAt: string;
  version: number;
  createdBy?: string;
}

export interface EvaluationContext {
  userId?: string;
  email?: string;
  environment?: string;
  country?: string;
  platform?: string;
  appVersion?: string;
  userAgent?: string;
  attributes?: Record<string, any>;
}

export interface EvaluationResult {
  flagKey: string;
  value: FlagValue;
  reason: EvaluationReason;
  variant?: string;
  ruleId?: string;
}

export type EvaluationReason =
  | "flag_disabled"
  | "default_value"
  | "whitelist"
  | "blacklist"
  | "rule_match"
  | "rollout"
  | "variant"
  | "environment_mismatch";

export interface AuditLog {
  id: string;
  flagKey: string;
  action: "create" | "update" | "delete" | "toggle";
  userId?: string;
  timestamp: string;
  before?: Partial<Flag>;
  after?: Partial<Flag>;
  description?: string;
}
