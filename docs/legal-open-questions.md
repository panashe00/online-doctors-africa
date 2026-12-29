# Open questions for Zimbabwe data-protection counsel

**Owner:** Zimbabwe data-protection counsel: TBD, nominated by ODA  
**Status:** Open; technical implementation proceeds with configurable policy values. No answer in this document is legal advice or an approved legal position.

Please provide a written answer, source, and effective date for each question. ODA should attach the response or link it from this file before enabling the affected production behavior.

1. **Cross-border hosting:** Which locations and subprocessors may process or store personal, health, payment, and backup data? What transfer safeguards or notices are required? Confirm permitted AWS region(s), telemetry/Sentry regions, support access, and disaster-recovery locations.
2. **POTRAZ notification:** Does ODA or any provider need to register or notify POTRAZ as a data controller, processor, platform, or health-data service? Who files, when, and what evidence is required?
3. **Health-data consent:** What consent wording, purposes, recipients, withdrawal behavior, and evidence must apply to EHR collection, provider access, telemedicine, referrals, prescriptions, and sharing? Which processing grounds or exceptions apply when consent is withdrawn?
4. **Health ID:** Is a health identifier required or permitted? Which issuer, format, validation, use, masking, retention, and correction rules apply? May ODA collect or derive a national identifier?
5. **Minors:** What age thresholds and capacity rules apply? Who may provide consent, how must guardian authority be verified, what assent is needed, and when can a minor exercise rights independently? Define emergency and safeguarding exceptions.
6. **Breach-reporting window:** What events count as a notifiable breach, which authority/data subjects must be notified, what timing starts the clock, and what content and recordkeeping are required?
7. **Telemedicine rules:** What provider licensure, patient-location, consent, recordkeeping, prescribing, emergency, and cross-border restrictions apply to virtual consultations and remote follow-up?
8. **Retention and deletion:** Give approved retention periods and legal holds by data category, including EHR notes, prescriptions, audit trails, identity/session records, payment/ledger records, consent, support records, logs, backups, and derived analytics. Specify deletion, anonymization, and restoration behavior.
9. **Data-subject requests:** Confirm available rights, identity verification, response deadlines, exceptions for clinical/financial/audit records, appeal/escalation handling, and what evidence of fulfillment must be retained.
10. **Consent text and versioning:** Provide approved text per purpose, language and jurisdiction, required version/effective-date handling, and treatment of existing accounts when the text changes.

## Configurable implementation inputs

The application/deployment configuration exposes retention periods by category, consent text and version, minor-consent behavior, and hosting region through environment/configuration inputs and the authenticated privacy policy endpoint. The retention values currently describe policy only; automatic deletion, anonymization, and preservation schedules are not yet implemented. Until counsel supplies values, deployments must use explicit non-production placeholders and production readiness remains an owned checklist item. Do not infer approval from a successful deployment.

