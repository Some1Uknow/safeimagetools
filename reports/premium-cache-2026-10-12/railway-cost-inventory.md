# Railway cost inventory — 12 October 2026

Read-only CLI usage for September 13–October 13 billing cycle. Rounded values are usage charges, not the final invoice.

| Project/service | Usage USD |
| --- | ---: |
| reel-creator project | 1.7449 |
| deleted kove project | 1.0939 |
| iLoveIMG existing MCP service | 0.8538 |
| Premium staging worker | 0.0196 |
| learnsol-build-runner project | 0.0116 |

Workspace total around 3.7237; memory accounts for 3.6620. Premium staging worker has spent about two cents, within its earlier $0.50 test authorization. Historical service metrics do not imply it incurred the workspace's entire bill.

The owner explicitly authorized a workspace-wide $4 compute hard limit, accepting effects on all projects. Railway rejected the exact request: Compute hard limit must be at least $10, or exactly $0. Attempted $4 email alert was also rejected: minimum $5, or exactly $0. Neither setting was saved. No $10 limit, $5 alert or $0 shutdown was substituted without authorization. Compute hard limit remains unset; agent limit remains unchanged.

Hobby includes $5 usage under its standard published pricing; reconcile credits/minimum and taxes against the actual invoice. Higher-tier purchase is not justified by the workspace total alone. A continuous loaded image model still creates future idle-memory usage, unlike this short staging test. Current Premium staging worker remains stopped.

Production deployment is requested, but live auth/database/payment/storage configuration remains unresolved; do not describe the paid checkout as enabled or substitute sandbox data into production.
