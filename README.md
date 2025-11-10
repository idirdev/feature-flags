# feature-flags

[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue?logo=typescript)](https://typescriptlang.org/)
[![Express](https://img.shields.io/badge/Express-4.19-000000?logo=express)](https://expressjs.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A complete feature flag management service with a rule engine, percentage rollouts, A/B testing variants, audit logging, and a client SDK.

## Features

- **Flag management** - Create, update, toggle, delete flags via REST API
- **Rule engine** - Evaluate flags based on user attributes with 16 operators
- **Percentage rollout** - Gradually roll out features using consistent hashing
- **A/B testing** - Weighted variant distribution for experiments
- **User targeting** - Whitelist/blacklist specific users
- **Environment support** - Target flags to staging, production, etc.
- **Audit logging** - Track all flag changes with before/after state
- **Client SDK** - Polling-based SDK with caching and change callbacks
- **Bulk operations** - Import/export flags for environment migration

## Quick Start

```bash
npm install
npm run build
npm start
```

The server starts on port 3000 by default.

## API Reference

### Flags

```http
GET    /api/flags                    # List all flags
GET    /api/flags/:key               # Get a flag
POST   /api/flags                    # Create a flag
PATCH  /api/flags/:key               # Update a flag
DELETE /api/flags/:key               # Delete a flag
POST   /api/flags/:key/toggle        # Toggle a flag
POST   /api/flags/:key/evaluate      # Evaluate a flag
POST   /api/evaluate                 # Evaluate all flags
```

### Audit

```http
GET /api/audit-log                   # Get audit log
GET /api/audit-log?flagKey=my-flag   # Filter by flag
```

### Bulk Operations

```http
GET  /api/flags/export               # Export all flags
POST /api/flags/import               # Import flags
```

### Create a Flag

```bash
curl -X POST http://localhost:3000/api/flags \
  -H "Content-Type: application/json" \
  -d '{
    "key": "new-checkout",
    "name": "New Checkout Flow",
    "description": "Redesigned checkout experience",
    "enabled": true,
    "defaultValue": false,
    "rules": [
      {
        "id": "beta-users",
        "conditions": [
          { "attribute": "email", "operator": "ends_with", "value": "@company.com" }
        ],
        "conditionLogic": "and",
        "value": true,
        "priority": 1
      }
    ],
    "rollout": { "percentage": 25 },
    "tags": ["checkout", "experiment"]
  }'
```

### Evaluate a Flag

```bash
curl -X POST http://localhost:3000/api/flags/new-checkout/evaluate \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-123",
    "email": "alice@company.com",
    "environment": "production",
    "country": "US",
    "attributes": { "plan": "pro" }
  }'
```

## SDK Usage

```typescript
import { FeatureFlagSDK } from "feature-flags";

const sdk = new FeatureFlagSDK({
  apiUrl: "http://localhost:3000/api",
  apiKey: "your-api-key",
  pollingIntervalMs: 30000,
  defaultContext: { environment: "production" },
});

await sdk.init();

// Check if feature is enabled
const enabled = await sdk.isEnabled("new-checkout", { userId: "user-123" });

// Get variant for A/B test
const variant = await sdk.getVariant("pricing-page", { userId: "user-123" });

// Get typed value
const limit = await sdk.getValue("rate-limit", 100, { userId: "user-123" });

// Listen for changes
const unsubscribe = sdk.onChange((flagKey, newValue, oldValue) => {
  console.log(`Flag ${flagKey} changed: ${oldValue} -> ${newValue}`);
});

// Cleanup
unsubscribe();
sdk.destroy();
```

## Rule Engine Operators

| Operator | Description | Example |
|----------|-------------|---------|
| `eq` | Equals | `country eq "US"` |
| `neq` | Not equals | `plan neq "free"` |
| `gt` | Greater than | `age gt 18` |
| `gte` | Greater or equal | `score gte 100` |
| `lt` | Less than | `age lt 65` |
| `lte` | Less or equal | `score lte 50` |
| `contains` | Contains substring | `email contains "company"` |
| `not_contains` | Does not contain | `name not_contains "test"` |
| `starts_with` | Starts with | `email starts_with "admin"` |
| `ends_with` | Ends with | `email ends_with ".com"` |
| `in` | In list | `country in ["US", "CA", "UK"]` |
| `not_in` | Not in list | `plan not_in ["free", "trial"]` |
| `regex` | Regex match | `email regex "^[a-z]+@"` |
| `semver_gt` | Version greater than | `appVersion semver_gt "2.0.0"` |
| `semver_lt` | Version less than | `appVersion semver_lt "3.0.0"` |
| `semver_eq` | Version equals | `appVersion semver_eq "2.1.0"` |

## Rollout Strategies

### Percentage Rollout
Gradually enable a feature for a percentage of users using consistent hashing (same user always gets the same result).

### Variant Distribution
Run A/B/n tests with weighted variant distribution:

```json
{
  "variants": [
    { "key": "control", "value": "original", "weight": 50 },
    { "key": "treatment-a", "value": "redesign-a", "weight": 25 },
    { "key": "treatment-b", "value": "redesign-b", "weight": 25 }
  ]
}
```

### User Targeting
- **Whitelist**: Always return the flag's first rule value for listed users
- **Blacklist**: Always return the default value for listed users

## License

MIT

---

## 🇫🇷 Documentation en français

### Description
`feature-flags` est un service complet de gestion des feature flags avec un moteur de règles, des déploiements progressifs par pourcentage, des tests A/B avec variantes, un journal d'audit et un SDK client. Il expose une API REST et supporte 16 opérateurs de ciblage utilisateur.

### Installation
```bash
npm install
npm run build
npm start
```

Le serveur démarre sur le port 3000 par défaut.

### Utilisation
```typescript
import { FeatureFlagSDK } from 'feature-flags';

const sdk = new FeatureFlagSDK({
  apiUrl: 'http://localhost:3000/api',
  pollingIntervalMs: 30000,
  defaultContext: { environment: 'production' },
});

await sdk.init();
const enabled = await sdk.isEnabled('nouveau-checkout', { userId: 'user-123' });
```

Consultez la documentation anglaise ci-dessus pour la référence complète de l'API REST, les stratégies de déploiement et les opérateurs du moteur de règles.