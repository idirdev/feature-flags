import * as crypto from "crypto";
import { Flag, EvaluationContext, EvaluationResult, Rule, Condition, Operator, FlagValue } from "./types";

export class Evaluator {
  evaluate(flag: Flag, context: EvaluationContext): EvaluationResult {
    // Check if flag is enabled
    if (!flag.enabled) {
      return { flagKey: flag.key, value: flag.defaultValue, reason: "flag_disabled" };
    }

    // Check environment match
    if (flag.environments && flag.environments.length > 0 && context.environment) {
      if (!flag.environments.includes(context.environment)) {
        return { flagKey: flag.key, value: flag.defaultValue, reason: "environment_mismatch" };
      }
    }

    // Check blacklist
    if (flag.blacklist && context.userId && flag.blacklist.includes(context.userId)) {
      return { flagKey: flag.key, value: flag.defaultValue, reason: "blacklist" };
    }

    // Check whitelist
    if (flag.whitelist && context.userId && flag.whitelist.includes(context.userId)) {
      return { flagKey: flag.key, value: flag.rules.length > 0 ? flag.rules[0].value : true, reason: "whitelist" };
    }

    // Evaluate rules in priority order
    const sortedRules = [...flag.rules].sort((a, b) => a.priority - b.priority);
    for (const rule of sortedRules) {
      if (this.evaluateRule(rule, context)) {
        return { flagKey: flag.key, value: rule.value, reason: "rule_match", ruleId: rule.id };
      }
    }

    // Check percentage rollout
    if (flag.rollout && context.userId) {
      const inRollout = this.isInRollout(flag.key, context.userId, flag.rollout.percentage, flag.rollout.seed);
      if (inRollout) {
        // Check for variant distribution
        if (flag.variants && flag.variants.length > 0) {
          const variant = this.selectVariant(flag.key, context.userId, flag.variants);
          if (variant) {
            return { flagKey: flag.key, value: variant.value, reason: "variant", variant: variant.key };
          }
        }
        return { flagKey: flag.key, value: true, reason: "rollout" };
      }
      return { flagKey: flag.key, value: flag.defaultValue, reason: "rollout" };
    }

    // Check for variants without rollout
    if (flag.variants && flag.variants.length > 0 && context.userId) {
      const variant = this.selectVariant(flag.key, context.userId, flag.variants);
      if (variant) {
        return { flagKey: flag.key, value: variant.value, reason: "variant", variant: variant.key };
      }
    }

    return { flagKey: flag.key, value: flag.defaultValue, reason: "default_value" };
  }

  private evaluateRule(rule: Rule, context: EvaluationContext): boolean {
    const results = rule.conditions.map((condition) => this.evaluateCondition(condition, context));

    if (rule.conditionLogic === "or") {
      return results.some(Boolean);
    }
    return results.every(Boolean);
  }

  private evaluateCondition(condition: Condition, context: EvaluationContext): boolean {
    const attributeValue = this.getAttributeValue(condition.attribute, context);
    if (attributeValue === undefined) return false;

    return this.applyOperator(condition.operator, attributeValue, condition.value);
  }

  private getAttributeValue(attribute: string, context: EvaluationContext): any {
    // Check top-level context properties first
    const topLevel: Record<string, any> = {
      userId: context.userId,
      email: context.email,
      environment: context.environment,
      country: context.country,
      platform: context.platform,
      appVersion: context.appVersion,
      userAgent: context.userAgent,
    };

    if (attribute in topLevel) return topLevel[attribute];

    // Check custom attributes
    if (context.attributes && attribute in context.attributes) {
      return context.attributes[attribute];
    }

    // Support dot notation for nested attributes
    if (context.attributes && attribute.includes(".")) {
      const parts = attribute.split(".");
      let current: any = context.attributes;
      for (const part of parts) {
        if (current && typeof current === "object" && part in current) {
          current = current[part];
        } else {
          return undefined;
        }
      }
      return current;
    }

    return undefined;
  }

  private applyOperator(operator: Operator, actual: any, expected: any): boolean {
    switch (operator) {
      case "eq": return actual === expected;
      case "neq": return actual !== expected;
      case "gt": return actual > expected;
      case "gte": return actual >= expected;
      case "lt": return actual < expected;
      case "lte": return actual <= expected;
      case "contains": return String(actual).includes(String(expected));
      case "not_contains": return !String(actual).includes(String(expected));
      case "starts_with": return String(actual).startsWith(String(expected));
      case "ends_with": return String(actual).endsWith(String(expected));
      case "in": return Array.isArray(expected) && expected.includes(actual);
      case "not_in": return Array.isArray(expected) && !expected.includes(actual);
      case "regex": return new RegExp(expected).test(String(actual));
      case "semver_gt": return this.compareSemver(actual, expected) > 0;
      case "semver_lt": return this.compareSemver(actual, expected) < 0;
      case "semver_eq": return this.compareSemver(actual, expected) === 0;
      default: return false;
    }
  }

  private isInRollout(flagKey: string, userId: string, percentage: number, seed?: string): boolean {
    const hashInput = `${seed || flagKey}:${userId}`;
    const hash = crypto.createHash("md5").update(hashInput).digest("hex");
    const hashValue = parseInt(hash.substring(0, 8), 16);
    const normalizedValue = (hashValue / 0xffffffff) * 100;
    return normalizedValue < percentage;
  }

  private selectVariant(flagKey: string, userId: string, variants: { key: string; value: FlagValue; weight: number }[]): { key: string; value: FlagValue } | null {
    const totalWeight = variants.reduce((sum, v) => sum + v.weight, 0);
    if (totalWeight === 0) return null;

    const hashInput = `${flagKey}:variant:${userId}`;
    const hash = crypto.createHash("md5").update(hashInput).digest("hex");
    const hashValue = parseInt(hash.substring(0, 8), 16);
    const normalizedValue = (hashValue / 0xffffffff) * totalWeight;

    let cumulative = 0;
    for (const variant of variants) {
      cumulative += variant.weight;
      if (normalizedValue < cumulative) {
        return { key: variant.key, value: variant.value };
      }
    }

    return { key: variants[variants.length - 1].key, value: variants[variants.length - 1].value };
  }

  private compareSemver(a: string, b: string): number {
    const partsA = String(a).split(".").map(Number);
    const partsB = String(b).split(".").map(Number);

    for (let i = 0; i < 3; i++) {
      const va = partsA[i] || 0;
      const vb = partsB[i] || 0;
      if (va > vb) return 1;
      if (va < vb) return -1;
    }
    return 0;
  }
}
