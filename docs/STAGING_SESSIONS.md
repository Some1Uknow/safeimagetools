# Temporary staging backend sessions

The staging backend is stopped outside testing sessions so its five-second image queue polling, 30-second heartbeat, and maintenance queries cannot keep the Neon staging compute active all day. Production is unaffected. Browser-only image tools remain available while staging auth, credits, and AI APIs are unavailable.

## Start or stop

In GitHub Actions, open **Staging backend session**, choose **Run workflow** on `main`, select `start`, and choose 10–120 minutes (default 60). Allow up to three minutes for startup. Select `stop` to finish early. Starting again extends an existing lease without shortening it, up to two hours from the current start.

A watchdog runs every 15 minutes and stops active staging deployments after the lease expires. Missing or invalid expiry values fail closed and also stop staging. GitHub can delay scheduled jobs, so expiry is not an exact shutdown time or a hard spending cap. Use explicit `stop` when finished and check the workflow outcome. The watchdog cannot run if GitHub Actions is disabled, its credential expires, or its environment requires unattended approval. Check failed watchdog runs promptly.

Staging deployment verification automatically requests a 10-minute lease and waits for backend health before checking remote isolation and deploying the staging website. It preserves any longer manual testing lease. The watchdog stops it afterward, including when verification fails. Build, format, utility and monetization tests continue using the built artifact and disposable local Postgres; they do not need Neon.

## Credential and scope

Create a Railway **project token scoped to the staging environment** in project `iloveimg-mcp`. Store it as `RAILWAY_STAGING_TOKEN` in this repository's GitHub Environment `staging`. Do not use an account-wide or production token. The controller fixes project, environment and service IDs in source and validates every deployment identity before stopping/redeploying it. No workflow input can choose production.

The controller stores `STAGING_SESSION_EXPIRES_AT` and the last healthy `STAGING_SESSION_DEPLOYMENT_ID` as staging Railway service variables, with `skipDeploys: true`. It resumes the existing image rather than uploading code. Both manual control and deployment verification share one GitHub concurrency group to avoid racing a stop with verification.

The GitHub `staging` Environment allows the trusted `main` and `staging` branches: scheduled/manual session control runs from `main`, while staging deployments run from `staging`. There are no human approval requirements on the watchdog; production environment policies are unchanged.

`staging-session.yml` must be present on the default branch (`main`) for scheduled runs and manual dispatch. Changes follow release branch → staging PR → main PR. Creating the workflow on a feature branch alone does not activate the watchdog.

## Verify and recover

1. Run `start 10`; confirm deployment reaches SUCCESS and the staging `/health` endpoint returns 200.
2. Run `stop`; confirm the deployment is stopped. Do not query Neon during its idle window.
3. After at least five minutes without other clients, inspect the Neon endpoint through the control API/dashboard and confirm `idle`.
4. Confirm production health remains 200.

If start fails, inspect the bounded Railway deployment logs. The controller refuses to redeploy a stored image whose project/environment/service differs from staging. If a new backend release is needed, deploy it through the approved backend release process during an active session; the next start records its healthy image.

## Cost expectation

Neon charges compute size multiplied by active hours. Pausing staging removes continuous backend polling, but visitors, database consoles, external monitors, migrations, and other clients can still wake Neon. Do not promise zero usage. Investigate the warning's exact project ID if its reported allowance differs from the connected project's counters.
