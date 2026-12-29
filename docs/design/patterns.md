# ODA interaction patterns

| Pattern             | Use                                                                                                                                         | Avoid                                                              | States                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Status timeline     | Show an ordered consultation, booking, verification, order or payment journey.                                                              | Do not imply a future step has happened.                           | Current, past, future, loading, error, offline.                                                      |
| Status badge        | Label a state in a list or detail view using the shared definition.                                                                         | Never communicate state through colour alone.                      | Neutral, success, pending, held, danger, info.                                                       |
| Service rail queue  | Align requests, timing and state beside the selected detail in a provider console.                                                          | Avoid exposing full clinical details in the rail.                  | Selected, unselected, empty, loading, error, offline.                                                |
| Review queue        | Select a verification, order or request for inspection. Show list and detail together on wide screens, and one at a time on narrow screens. | Do not trigger approval by selecting a row.                        | Selected, unselected, empty, loading, error, offline, restricted detail.                             |
| Payment sheet       | Review the amount, currency and consequence before a payment.                                                                               | Do not conceal fees or substitute a generic confirmation.          | Open, closed, processing, failure, restricted.                                                       |
| Balance card        | Explain pending, held and available funds independently.                                                                                    | Never add values across currencies without an explicit conversion. | Ready, loading, empty, error, offline.                                                               |
| Verification wizard | Compose labeled fields and upload controls into reviewable steps.                                                                           | Do not imply submitted credentials are verified.                   | Editing, validation error, uploading, submitted, pending, restricted.                                |
| Slot picker         | Select an available appointment time.                                                                                                       | Never allow a disabled slot to be selected.                        | Available, selected, unavailable, empty, loading, error, offline.                                    |
| Document upload     | Attach an allowed record with visible progress and retry.                                                                                   | Do not accept files outside the configured limits.                 | Idle, invalid, uploading, complete, failed. Disable submission and wizard navigation during uploads. |
| Consent notice      | Explain the scope and recipient before collecting consent using labeled controls.                                                           | Do not preselect consent or hide its consequences.                 | Unselected, selected, validation error, restricted.                                                  |
| Sensitive field     | Mask identifiers and clinical previews until an authorized reveal is audited.                                                               | Do not use for information that should never reach the client.     | Masked, revealing, revealed, audit error, restricted.                                                |
| Emergency access    | Keep the emergency entry reachable from the shell, including narrow screens.                                                                | Do not bury it inside a navigation menu.                           | Available, offline with locally available calling, restricted actions.                               |
| Profile card        | Compare provider summaries with explicit verification and recommendation labels.                                                            | Do not present a recommendation as verification.                   | Ready, loading, empty, error, offline.                                                               |
| Dashboard widget    | Compose context-specific summaries within a common frame.                                                                                   | Do not fork a dashboard per role.                                  | Ready, loading, empty, error, offline.                                                               |
| Data table          | Browse sortable, filterable and paginated records with explicit row actions.                                                                | Avoid putting sensitive values into unmasked previews.             | Ready, loading, empty, error, offline, filtered.                                                     |
| Confirmation        | Confirm an irreversible or money-moving action with its consequences.                                                                       | Do not submit on opening the dialog.                               | Open, cancelled, processing, failed, complete.                                                       |
| Order cart          | Review product quantities, remove items and see a currency-specific total before checkout.                                                  | Never combine currencies or hide the total.                        | Ready, empty, loading, error, offline.                                                               |

Feature screens supply permission decisions and domain transitions. Restricted content must be withheld by the server. A visual mask is a presentation safeguard and does not authorize access. Features provide an audit callback before revealing sensitive data and wrap asynchronous views in `DataView` or `WidgetFrame`.

| Pattern             | Use                                                                 | Avoid                                                         | States                                                                    |
| ------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Authentication form | Collect an identifier and verify a one-time code.                   | Never display the code or disclose whether an account exists. | Identifier, code, validation error, submitting, expired, locked, offline. |
| Context switcher    | Select an active role and scoped entity within the current session. | Never offer unverified or unauthorized contexts.              | Current, available, switching, failure, unavailable, offline.             |

| Pattern                    | Use                                                                                                                                                                                                         | Avoid                                      | States                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| Configured fields          | Render supported field types from a requirement set.                                                                                                                                                        | Do not branch on provider type.            | Editing, validation error, disabled.                              |
| Verification decision form | Select an explicit review action using a radio group, collect a reason where required, and confirm the consequence. Approval requires opening the credentials and submitted documents in the review screen. | Do not decide when selecting a queue item. | Approve, reject, request information, validation error, disabled. |

## Stage 3 use

- Balance cards show available and held amounts for patients, and available and pending amounts for providers, separately for each currency.
- Data table shows wallet history, provider earnings and journal references. Money values use Money.
- Confirmation reviews the recipient, direction, amount and reason for an administrator adjustment. Recipient identifiers are revealed through an audited SensitiveField before confirmation. Status badges show the current earning state separately from transaction type.
- Journal inspection uses ListDetail with a back action on narrow screens and a selected record indicator. Cached balances and history remain visible with a last-updated notice when offline or refresh fails.
- Sensitive field remains the required pattern for personal identifiers. The explorer shows journal references without patient identifiers.

The shared DataTable also supports the narrow layout described below.

- Narrow data table uses `DataTable` with `compactAtNarrow` to show labeled records on small screens and a table on wider screens. It preserves keyboard sorting and actions. States cover ready, loading, empty, error, offline and filtered. Empty and filtered states accept contextual guidance. Narrow sorting announces its direction.

## Entity earnings

Entity context uses the same earnings screen and balance card as personal providers. Entity accounts use entity ownership and remain separate from practitioner accounts. Only an active entity administrator with the registered view permission can read the active entity's earnings.

## Stage 4 use

- Payment sheet composes PaymentFlow for method selection, configured details, amount and consequence review, processing, confirmation, pending, success and failure. Retry after failure requires a new payment attempt. Uncertain submissions are checked using the original request reference before a new payment is started.
- Configured fields render method definitions supplied by the API. Money displays the amount and StatusBadge labels payment state.
- PaymentFlow covers loading, empty, error and offline through DataView. Payment submission is disabled while offline. Status changes are announced and focus moves to the new step or first invalid field. Stories cover every flow state.

## Stage 5 use

- Profile cards show approved practitioners, specialties, services and fees. Availability uses StatusBadge and fees use Money. Provider names in result previews use SensitiveField.
- Search filter panel renders API-configured select, currency and fee range, and boolean controls with explicit apply and reset actions. It supports ready, loading, empty, error and offline states. Labels and controls support keyboard navigation.
- Configured fields and shared form controls support the provider editor. DataView handles asynchronous states on search, detail and edit screens.
- Discovery preserves filters in the search URL and retains cached results with a last-loaded notice when offline. Filter validation omits cleared values and explains invalid fee ranges. Result actions include a distinct accessible context, and service fees appear beside their service names.
- The editor retains drafts while switching profiles or losing connectivity. Field errors identify the invalid input, and saving is disabled offline.

## Stage 6 use

- Service rail queue uses the shared queue tracker, list and detail composition, and status badges. Patient identifiers are omitted from queue previews. The administrator view is read-only.
- Countdown notice shows the response or retry window. Its timer has an accessible label and does not announce every second. Expiry is announced once.
- The consultation room composes WidgetFrame with a format-specific placeholder and explicit completion controls. WidgetFrame covers ready, loading, empty, error and offline states.
- Money displays the captured fee alongside a badge for pending, finalized or refunded payment. Confirmation explains capture on joining and refund on interruption. Queue status badges use the queue status definitions.
- Queue views retain last-confirmed data during connection failures, label its update time and disable actions. Service-specific controls identify the service in their accessible names. Admin queue numbers distinguish queues within the current snapshot.

## Stage 7 use

- Sensitive field masks clinical previews until an audited record refresh succeeds. Data tables and shared list/detail layouts organize patient records.
- Service rail queue and the consultation frame host the clinician workspace. Status badges use the existing consultation status definitions.
- Clinical entry form provides labeled note and measurement fields, required-field feedback, submission state and shared data states. Use it for encounter entries. Preserve drafts on failed submissions.
- Nurse vitals assignments show the exact target account and consultation scope in a confirmation before granting or revoking access.
- Formulary selector provides a labeled search combobox with keyboard selection, loading, empty, error and offline states. Confirm the prescription before issuance.
- Configured fields and confirmation reuse shared controls. Every record view uses DataView and keeps clinical data out of persistent browser storage.

## Stage 8 use

- ResponsiveGrid lays out service, product, staff and order cards in a single column on narrow screens and two columns when space allows. Use it for semantic lists and card forms; keep asynchronous states in DataView or WidgetFrame.
- Order cart composes shared buttons, Money and DataView to review products and proceed to PaymentFlow. It provides ready, empty, loading, error and offline states and keeps remove/checkout actions keyboard accessible.
- Entity portal, service and product listings use ProfileCard, DataView, Money and StatusBadge. Pharmacy recommendations use RecommendedTag within ProfileCard. The portal displays staff, services, inventory and order status with loading, empty, error and offline states.

## Stage 9 use

- SlotPicker selects an available in-person appointment time. Disabled or claimed slots are omitted from the patient selection and reservation is serialized by a unique slot claim.
- Patient and provider booking views use ProfileCard, DataView, Money, configured StatusBadge definitions and StatusTimeline. Booking cards show the provider/service identity, request reason, current state and allowed next action.
- The platform-admin active home visit view uses DataTable as a read-only table with loading, empty, error, offline and narrow-card states. It shows provider, masked area, preferred window, current status and last location update without exact address or live coordinates.
- Provider request cards use the shared ProfileCard and Button components for accept/decline and visit actions. Patient/provider action differences follow the booking state and role permissions.
- Patients receive the latest nurse GPS point, last-updated time and straight-line distance while the nurse is en route. The nurse shares updates through the browser location permission and an idempotent booking write.
- Home visit exact addresses are withheld by the API from nurses until acceptance. The request screen shows the exact address only to the patient. A six digit arrival code is shown to the patient after request and checked by the nurse before the visit can start.
- Request forms reuse FormField, Input, Button and OfflineBanner. Disabled actions retain readable text contrast. These screens reuse existing patterns; Stage 9 introduces no new @oda/ui pattern.

## Stage 10 use

- Stage 10 adds API and infrastructure controls and does not add a user-facing screen. It introduces no new interaction pattern and does not consume a screen pattern from this catalog.
- Consent event capture and data-subject request tracking are API endpoints. Existing Consent notice guidance remains the design reference if a future screen is added; counsel-approved text and minor handling remain deployment policy inputs.
