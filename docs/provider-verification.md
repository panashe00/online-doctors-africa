# Provider verification

Run `pnpm dev:all` to start the local services and seed provider requirements. Sign in as a patient and open Profile to start verification. The seeded platform administrator can switch context and open Administration to review submissions.

Requirements live in `provider_types` and `verification_requirement_sets`. Each set defines fields, document requirements, allowed MIME types and byte limits. Add a provider type and its requirement set as seed data to make it available in the wizard. Both clinical permission flags start disabled. An administrator can enable either flag after approval.

The transition table lives in the verification module. A provider can edit a draft or a submission needing information. A submitted record can be approved, rejected or returned for information. Approved and rejected submissions are terminal. Verification events are protected against updates and deletes by a database trigger.

## Storage contract

Local SeaweedFS uses the development-only credentials in `docker/seaweedfs/s3.json`. Keep the bucket private. The API signs uploads for an exact size and content type, checks object metadata before sealing the upload under a separate key, and signs short-lived downloads. Configure bucket CORS for the web origin and PUT, GET and HEAD when deploying to AWS.

CI runs the storage contract against SeaweedFS. In staging, use a dedicated private AWS bucket and credentials with object read, write and copy access. Unset `S3_ENDPOINT`, set `S3_BUCKET` and `AWS_REGION`, and run

```bash
S3_CONTRACT_AWS=1 pnpm --filter @oda/api test:integration -- file-storage.e2e-spec.ts
```

This creates test objects under the `contract/` and `contract-sealed/` prefixes. Apply a lifecycle rule to those prefixes in the staging bucket. The staging contract has not been run without AWS credentials.

The CI workflow also includes a manually dispatched staging job. Configure the GitHub `staging` environment with `S3_BUCKET` and `AWS_REGION` variables and an `AWS_ROLE_ARN` secret for OIDC role assumption. Dispatch the workflow to run the AWS contract.
