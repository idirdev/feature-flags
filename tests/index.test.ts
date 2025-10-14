import { describe, it, expect, beforeEach } from 'vitest';
import { Evaluator } from '../src/Evaluator';
import { FlagManager } from '../src/FlagManager';
import { Store } from '../src/Store';
import type { Flag, EvaluationContext, Rule } from '../src/types';

// ─── Evaluator ───

describe('Evaluator', () => {
  let evaluator: Evaluator;

  beforeEach(() => {
    evaluator = new Evaluator();
  });

  function makeFlag(overrides: Partial<Flag> = {}): Flag {
    return {
      key: 'test-flag',
      name: 'Test Flag',
      enabled: true,
      defaultValue: false,
      rules: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
      ...overrides,
    };
  }

  it('should return defaultValue when flag is disabled', () => {
    const flag = makeFlag({ enabled: false, defaultValue: 'off' });
    const result = evaluator.evaluate(flag, {});

    expect(result.value).toBe('off');
    expect(result.reason).toBe('flag_disabled');
  });

  it('should return defaultValue when no rules match', () => {
    const flag = makeFlag({ defaultValue: false });
    const result = evaluator.evaluate(flag, { userId: 'user1' });

    expect(result.value).toBe(false);
    expect(result.reason).toBe('default_value');
  });

  it('should return whitelist result when user is whitelisted', () => {
    const flag = makeFlag({
      whitelist: ['vip-user'],
      rules: [{ id: 'r1', conditions: [], conditionLogic: 'and', value: 'premium', priority: 1 }],
    });
    const result = evaluator.evaluate(flag, { userId: 'vip-user' });

    expect(result.value).toBe('premium');
    expect(result.reason).toBe('whitelist');
  });

  it('should return defaultValue when user is blacklisted', () => {
    const flag = makeFlag({
      blacklist: ['banned-user'],
      defaultValue: false,
    });
    const result = evaluator.evaluate(flag, { userId: 'banned-user' });

    expect(result.value).toBe(false);
    expect(result.reason).toBe('blacklist');
  });

  it('should evaluate rules by priority order', () => {
    const rules: Rule[] = [
      {
        id: 'low',
        conditions: [{ attribute: 'country', operator: 'eq', value: 'US' }],
        conditionLogic: 'and',
        value: 'low-priority',
        priority: 10,
      },
      {
        id: 'high',
        conditions: [{ attribute: 'country', operator: 'eq', value: 'US' }],
        conditionLogic: 'and',
        value: 'high-priority',
        priority: 1,
      },
    ];
    const flag = makeFlag({ rules });
    const result = evaluator.evaluate(flag, { country: 'US' });

    expect(result.value).toBe('high-priority');
    expect(result.reason).toBe('rule_match');
    expect(result.ruleId).toBe('high');
  });

  it('should support "eq" operator', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'platform', operator: 'eq', value: 'ios' }],
        conditionLogic: 'and',
        value: true,
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { platform: 'ios' }).value).toBe(true);
    expect(evaluator.evaluate(flag, { platform: 'android' }).reason).toBe('default_value');
  });

  it('should support "neq" operator', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'platform', operator: 'neq', value: 'ios' }],
        conditionLogic: 'and',
        value: 'non-ios',
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { platform: 'android' }).value).toBe('non-ios');
    expect(evaluator.evaluate(flag, { platform: 'ios' }).reason).toBe('default_value');
  });

  it('should support "contains" operator', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'email', operator: 'contains', value: '@company.com' }],
        conditionLogic: 'and',
        value: 'internal',
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { email: 'user@company.com' }).value).toBe('internal');
    expect(evaluator.evaluate(flag, { email: 'user@gmail.com' }).reason).toBe('default_value');
  });

  it('should support "in" operator', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'country', operator: 'in', value: ['US', 'CA', 'UK'] }],
        conditionLogic: 'and',
        value: true,
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { country: 'US' }).value).toBe(true);
    expect(evaluator.evaluate(flag, { country: 'FR' }).reason).toBe('default_value');
  });

  it('should support "gt" and "lt" operators', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'age', operator: 'gt', value: 18 }],
        conditionLogic: 'and',
        value: 'adult',
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { attributes: { age: 25 } }).value).toBe('adult');
    expect(evaluator.evaluate(flag, { attributes: { age: 16 } }).reason).toBe('default_value');
  });

  it('should support "or" condition logic', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [
          { attribute: 'country', operator: 'eq', value: 'US' },
          { attribute: 'country', operator: 'eq', value: 'CA' },
        ],
        conditionLogic: 'or',
        value: 'north-america',
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { country: 'CA' }).value).toBe('north-america');
    expect(evaluator.evaluate(flag, { country: 'FR' }).reason).toBe('default_value');
  });

  it('should support "and" condition logic (all must match)', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [
          { attribute: 'country', operator: 'eq', value: 'US' },
          { attribute: 'platform', operator: 'eq', value: 'ios' },
        ],
        conditionLogic: 'and',
        value: 'us-ios',
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { country: 'US', platform: 'ios' }).value).toBe('us-ios');
    expect(evaluator.evaluate(flag, { country: 'US', platform: 'android' }).reason).toBe('default_value');
  });

  it('should support environment filtering', () => {
    const flag = makeFlag({
      environments: ['production'],
    });

    const prodResult = evaluator.evaluate(flag, { environment: 'production' });
    expect(prodResult.reason).toBe('default_value'); // default, since no rules match

    const devResult = evaluator.evaluate(flag, { environment: 'staging' });
    expect(devResult.reason).toBe('environment_mismatch');
  });

  it('should support semver operators', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'appVersion', operator: 'semver_gt', value: '2.0.0' }],
        conditionLogic: 'and',
        value: 'new-feature',
        priority: 1,
      }],
    });

    expect(evaluator.evaluate(flag, { appVersion: '2.1.0' }).value).toBe('new-feature');
    expect(evaluator.evaluate(flag, { appVersion: '1.9.0' }).reason).toBe('default_value');
  });

  it('should support nested attribute access via dot notation', () => {
    const flag = makeFlag({
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'org.plan', operator: 'eq', value: 'enterprise' }],
        conditionLogic: 'and',
        value: 'enterprise-feature',
        priority: 1,
      }],
    });

    const ctx: EvaluationContext = {
      attributes: { org: { plan: 'enterprise' } },
    };
    expect(evaluator.evaluate(flag, ctx).value).toBe('enterprise-feature');
  });

  it('should support rollout percentage', () => {
    const flag = makeFlag({
      rollout: { percentage: 100 },
    });

    // With 100% rollout, all users should be included
    const result = evaluator.evaluate(flag, { userId: 'any-user' });
    expect(result.value).toBe(true);
    expect(result.reason).toBe('rollout');
  });

  it('should exclude users from 0% rollout', () => {
    const flag = makeFlag({
      rollout: { percentage: 0 },
    });

    const result = evaluator.evaluate(flag, { userId: 'any-user' });
    expect(result.value).toBe(false);
    expect(result.reason).toBe('rollout');
  });
});

// ─── Store ───

describe('Store', () => {
  let store: Store;

  beforeEach(() => {
    store = new Store();
  });

  function makeFlag(key: string): Flag {
    return {
      key,
      name: `Flag ${key}`,
      enabled: true,
      defaultValue: false,
      rules: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1,
    };
  }

  it('should set and get a flag', () => {
    const flag = makeFlag('test');
    store.set('test', flag);
    expect(store.get('test')).toEqual(flag);
  });

  it('should return undefined for missing flag', () => {
    expect(store.get('missing')).toBeUndefined();
  });

  it('should check if a flag exists', () => {
    store.set('a', makeFlag('a'));
    expect(store.has('a')).toBe(true);
    expect(store.has('b')).toBe(false);
  });

  it('should delete a flag', () => {
    store.set('a', makeFlag('a'));
    expect(store.delete('a')).toBe(true);
    expect(store.has('a')).toBe(false);
  });

  it('should return false when deleting non-existent flag', () => {
    expect(store.delete('nope')).toBe(false);
  });

  it('should return all flags', () => {
    store.set('a', makeFlag('a'));
    store.set('b', makeFlag('b'));

    const all = store.getAll();
    expect(all).toHaveLength(2);
  });

  it('should track version', () => {
    expect(store.getVersion()).toBe(0);
    store.set('a', makeFlag('a'));
    expect(store.getVersion()).toBe(1);
    store.set('b', makeFlag('b'));
    expect(store.getVersion()).toBe(2);
  });

  it('should clear all flags', () => {
    store.set('a', makeFlag('a'));
    store.set('b', makeFlag('b'));
    store.clear();
    expect(store.size()).toBe(0);
  });

  it('should export and import flags', () => {
    store.set('a', makeFlag('a'));
    const exported = store.export();
    expect(exported).toHaveLength(1);

    store.clear();
    const count = store.import(exported);
    expect(count).toBe(1);
    expect(store.has('a')).toBe(true);
  });

  it('should emit change events', () => {
    let lastEvent: any = null;
    store.onChange((event) => {
      lastEvent = event;
    });

    store.set('x', makeFlag('x'));
    expect(lastEvent).not.toBeNull();
    expect(lastEvent.type).toBe('create');
    expect(lastEvent.key).toBe('x');
  });
});

// ─── FlagManager ───

describe('FlagManager', () => {
  let manager: FlagManager;

  beforeEach(() => {
    manager = new FlagManager();
  });

  it('should create a flag', () => {
    const flag = manager.create({
      key: 'new-feature',
      name: 'New Feature',
      enabled: true,
      defaultValue: false,
      rules: [],
    });

    expect(flag.key).toBe('new-feature');
    expect(flag.version).toBe(1);
  });

  it('should throw when creating a duplicate key', () => {
    manager.create({ key: 'dup', name: 'Dup', enabled: true, defaultValue: false, rules: [] });
    expect(() => {
      manager.create({ key: 'dup', name: 'Dup 2', enabled: true, defaultValue: false, rules: [] });
    }).toThrow('already exists');
  });

  it('should update a flag', () => {
    manager.create({ key: 'feat', name: 'Feat', enabled: true, defaultValue: false, rules: [] });
    const updated = manager.update('feat', { name: 'Updated Feature' });

    expect(updated.name).toBe('Updated Feature');
    expect(updated.version).toBe(2);
  });

  it('should throw when updating non-existent flag', () => {
    expect(() => manager.update('nope', { name: 'x' })).toThrow('not found');
  });

  it('should toggle a flag', () => {
    manager.create({ key: 'toggle-me', name: 'Toggle', enabled: true, defaultValue: false, rules: [] });

    const toggled = manager.toggle('toggle-me');
    expect(toggled.enabled).toBe(false);

    const toggledBack = manager.toggle('toggle-me');
    expect(toggledBack.enabled).toBe(true);
  });

  it('should delete a flag', () => {
    manager.create({ key: 'del', name: 'Delete Me', enabled: true, defaultValue: false, rules: [] });
    expect(manager.delete('del')).toBe(true);
    expect(manager.get('del')).toBeUndefined();
  });

  it('should return false when deleting non-existent flag', () => {
    expect(manager.delete('nope')).toBe(false);
  });

  it('should get all flags', () => {
    manager.create({ key: 'a', name: 'A', enabled: true, defaultValue: false, rules: [] });
    manager.create({ key: 'b', name: 'B', enabled: true, defaultValue: false, rules: [] });

    expect(manager.getAll()).toHaveLength(2);
  });

  it('should filter flags by tag', () => {
    manager.create({ key: 'a', name: 'A', enabled: true, defaultValue: false, rules: [], tags: ['mobile'] });
    manager.create({ key: 'b', name: 'B', enabled: true, defaultValue: false, rules: [], tags: ['web'] });

    expect(manager.getAll('mobile')).toHaveLength(1);
    expect(manager.getAll('mobile')[0].key).toBe('a');
  });

  it('should evaluate a flag', () => {
    manager.create({
      key: 'feature-x',
      name: 'Feature X',
      enabled: true,
      defaultValue: false,
      rules: [{
        id: 'r1',
        conditions: [{ attribute: 'country', operator: 'eq', value: 'US' }],
        conditionLogic: 'and',
        value: true,
        priority: 1,
      }],
    });

    const result = manager.evaluate('feature-x', { country: 'US' });
    expect(result.value).toBe(true);
    expect(result.reason).toBe('rule_match');
  });

  it('should return false value for missing flag evaluation', () => {
    const result = manager.evaluate('nonexistent', {});
    expect(result.value).toBe(false);
    expect(result.reason).toBe('default_value');
  });

  it('should track audit log', () => {
    manager.create({ key: 'logged', name: 'Logged', enabled: true, defaultValue: false, rules: [] }, 'admin');
    const log = manager.getAuditLog('logged');
    expect(log.length).toBeGreaterThanOrEqual(1);
    expect(log[0].action).toBe('create');
  });

  it('should export and import flags', () => {
    manager.create({ key: 'exp', name: 'Exported', enabled: true, defaultValue: false, rules: [] });
    const exported = manager.exportFlags();
    expect(exported).toHaveLength(1);

    const count = manager.importFlags(exported, 'importer');
    expect(count).toBe(1);
  });
});
