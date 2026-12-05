# Production operations checklist

Non-authoritative operating guidance. This is not part of repository conformance and does not block a code-only change. Use it when a deployment/operations task explicitly authorizes and scopes the work. Values and live evidence remain environment-specific.

- Identify provider accounts, region, domains, budget and responsible operator.
- Inspect deployed IAM, database/storage access and production/nonproduction isolation.
- Confirm real email/OAuth/payment/storage behavior under authorized testing.
- Configure alert thresholds, destinations and ownership; verify delivery.
- Establish data-loss/recovery-time objectives and retention; test actual backups/restoration.
- Establish client export, deletion, offboarding and backup-retention procedures.
- Rehearse migration-sensitive deployments and interruption recovery.
- Record running image/source/configuration/schema versions in existing tooling.
- Roll security fixes out to affected deployments and track completion.

Repository configuration and local tests enable these activities but do not prove they occurred.
