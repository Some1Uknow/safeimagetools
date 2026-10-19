# Premium production readiness

The canonical readiness requirements are [specs/premium/PRODUCTION-READINESS.md](../specs/premium/PRODUCTION-READINESS.md). Current deployment topology, service IDs, flags and rollback are maintained in [the operations runbook](../specs/premium/RUNBOOK.md).

As checked on 19 October 2026, the website runs on Cloudflare and API/worker on the existing Railway production service. Google-only auth is deployed; public checkout remains disabled. Preserve existing resources, secrets, customer data and admission flags. Local/provider-double tests do not establish real payment or renewal acceptance.
