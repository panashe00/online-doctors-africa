# ODA interaction patterns

| Pattern             | Use                                                                                | Avoid                                                              | States                                                                   |
| ------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Status timeline     | Show an ordered consultation, booking, verification, order or payment journey.     | Do not imply a future step has happened.                           | Current, past, future, loading, error, offline.                          |
| Status badge        | Label a state in a list or detail view using the shared definition.                | Never communicate state through colour alone.                      | Neutral, success, pending, held, danger, info.                           |
| Service rail queue  | Align requests, timing and state beside the selected detail in a provider console. | Avoid exposing full clinical details in the rail.                  | Selected, unselected, empty, loading, error, offline.                    |
| Review queue        | Select a verification, order or request for inspection.                            | Do not trigger approval by selecting a row.                        | Selected, unselected, empty, loading, error, offline, restricted detail. |
| Payment sheet       | Review the amount, currency and consequence before a payment.                      | Do not conceal fees or substitute a generic confirmation.          | Open, closed, processing, failure, restricted.                           |
| Balance card        | Explain pending, held and available funds independently.                           | Never add values across currencies without an explicit conversion. | Ready, loading, empty, error, offline.                                   |
| Verification wizard | Compose labeled fields and upload controls into reviewable steps.                  | Do not imply submitted credentials are verified.                   | Editing, validation error, uploading, submitted, pending, restricted.    |
| Slot picker         | Select an available appointment time.                                              | Never allow a disabled slot to be selected.                        | Available, selected, unavailable, empty, loading, error, offline.        |
| Document upload     | Attach an allowed record with visible progress and retry.                          | Do not accept files outside the configured limits.                 | Idle, invalid, uploading, complete, failed.                              |
| Consent notice      | Explain the scope and recipient before collecting consent using labeled controls.  | Do not preselect consent or hide its consequences.                 | Unselected, selected, validation error, restricted.                      |
| Sensitive field     | Mask identifiers and clinical previews until an authorized reveal is audited.      | Do not use for information that should never reach the client.     | Masked, revealing, revealed, audit error, restricted.                    |
| Emergency access    | Keep the emergency entry reachable from the shell, including narrow screens.       | Do not bury it inside a navigation menu.                           | Available, offline with locally available calling, restricted actions.   |
| Profile card        | Compare provider summaries with explicit verification and recommendation labels.   | Do not present a recommendation as verification.                   | Ready, loading, empty, error, offline.                                   |
| Dashboard widget    | Compose context-specific summaries within a common frame.                          | Do not fork a dashboard per role.                                  | Ready, loading, empty, error, offline.                                   |
| Data table          | Browse sortable, filterable and paginated records with explicit row actions.       | Avoid putting sensitive values into unmasked previews.             | Ready, loading, empty, error, offline, filtered.                         |
| Confirmation        | Confirm an irreversible or money-moving action with its consequences.              | Do not submit on opening the dialog.                               | Open, cancelled, processing, failed, complete.                           |

Feature screens supply permission decisions and domain transitions. Restricted content must be withheld by the server. A visual mask is a presentation safeguard and does not authorize access. Features provide an audit callback before revealing sensitive data and wrap asynchronous views in `DataView` or `WidgetFrame`.

| Pattern             | Use                                                                 | Avoid                                                         | States                                                                    |
| ------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Authentication form | Collect an identifier and verify a one-time code.                   | Never display the code or disclose whether an account exists. | Identifier, code, validation error, submitting, expired, locked, offline. |
| Context switcher    | Select an active role and scoped entity within the current session. | Never offer unverified or unauthorized contexts.              | Current, available, switching, failure, unavailable, offline.             |

| Pattern | Use | Avoid | States |
| --- | --- | --- | --- |
| Configured fields | Render supported field types from a requirement set. | Do not branch on provider type. | Editing, validation error, disabled. |
| Verification decision form | Select an explicit review action and collect a reason where required. | Do not decide when selecting a queue item. | Approve, reject, request information, validation error, disabled. |
