# Suspected data breach runbook

1. Start the incident process immediately. Record discovery time, reporter, systems involved, and a safe request/correlation reference. Do not include affected people’s details in broad incident channels.
2. Contain access using the smallest reversible action: revoke exposed credentials, disable a compromised integration, or isolate the affected workload. Preserve logs and evidence; do not destroy or rotate evidence-bearing systems without coordination.
3. Engage ODA security, privacy, clinical-safety, and legal contacts. Counsel owner is **Zimbabwe data-protection counsel: TBD, nominated by ODA**.
4. Establish what data categories, accounts, systems, locations, and time window are affected. Use access-controlled evidence stores and minimum necessary identifiers.
5. Counsel/ODA determine authority and data-subject notification duties and deadlines. Do not infer the Zimbabwe reporting window; it is an open question in `docs/legal-open-questions.md`.
6. Record decisions, containment, notifications, and recovery evidence. Rotate affected secrets through the approved process and verify access logs.
7. Complete a post-incident review with corrective actions and owners.

**Owner:** ODA incident commander (individual TBD); privacy/legal decision owner is listed above.
