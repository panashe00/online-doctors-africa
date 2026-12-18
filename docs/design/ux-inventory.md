# ODA UX inventory

This inventory translates the customer journey map in `docs/system-design.pdf` and its text conversion in `docs/system-design.md` into screen families and reusable interaction patterns. Product section numbers below refer to the source map. The PDF is a single large canvas; its branch structure is read alongside the text conversion. Where the source is silent or leaves a decision open, this inventory records the gap instead of choosing a behavior.

## Contexts, screens, and interactions

### Patient

| Screen or surface | Main interactions and outcomes | Source stage |
| --- | --- | --- |
| Splash, welcome, login, register | Restore session; choose Patient or Service Provider mode; register or log in; switch mode later without logging out. | 1 |
| Patient onboarding | Enter date of birth, gender, location, emergency contact and optional photo; optionally add allergies, chronic conditions, and medications or skip. | 3 |
| Home | Reach emergency help; book a doctor or nurse; open prescriptions, records, labs, channels, and marketplace; review upcoming bookings and nearby providers. | 4 |
| Doctor discovery and profile | Filter by specialty, fee, rating, wait, and online status; inspect formats, live stats, bio, and reviews; notify when offline doctor returns; choose virtual video/audio/chat or in-person and open booking. | 5 |
| Doctor live queue and consultation | Join shared queue; see position and wait; answer video/audio ring or chat prompt; respond within countdown; leave or rejoin app while server keeps position; review receipt, rate, view prescription, or book follow-up. | 5a |
| Doctor in-person request and confirmation | Select published slot; state reason; request booking; wait for doctor decision; pay after acceptance before grace period ends; view confirmed location and reminder. | 5b |
| Nurse discovery and booking | Toggle map/list; filter distance, service, rating, fee; select in-app consultation or home visit; book service. | 6, 6a |
| Home visit tracking and resolution | Track nurse arrival and visit; respond to cancellation or no-show; find another nurse or reschedule; understand any travel-stage cancellation fee. | 6a, 6b |
| Wallet | View spend-only balance; top up by card or mobile money; confirm top-up; inspect dated top-ups, spends, and wallet-credit refunds. | 17a |
| Booking interruption | See plain explanation; reschedule with same doctor, choose another doctor at same fee, or refund to wallet. | 17b |
| EHR overview | Review consultation history, diagnoses, vitals, and documents; upload a tagged record; share records with a provider or pharmacy. | 8 |
| Prescriptions and pharmacy choice | Review prescription; download PDF; send to any pharmacy; see affiliated options marked recommended; review itemized quote; decline or pay; choose delivery or pickup; track fulfillment. | 9, 13f |
| Lab requests | Review request and requester; find a facility; book and pay for a slot; view booking confirmation and results in records. | 10 |
| Emergency directory | Call ambulance, national line, or nearest ER; view emergency-capable facilities; share location; alert saved contact. One-tap calling must still work offline. | 11 |
| Channels | Discover public/private channels; inspect feed and provider services; join or request access; follow or view channel. | 7 |
| Marketplace, product/service detail, cart, order | Browse care and products by category; inspect provider, price, and rating; book a service or buy an item; choose delivery/pickup; review unified order history. | 16 |
| Invitations and profile affiliations | Accept or decline entity invitation; see active affiliation badges and public team members. | 13b, 13e |

### Doctor or allied health professional

Allied health professionals use the same journey as doctors. Specialty labels change; prescribing and lab-request actions depend on permission flags.

| Screen or surface | Main interactions and outcomes | Source stage |
| --- | --- | --- |
| Provider role selection and details | Select Doctor & Allied Health; enter specialty, registration, experience, qualifications, formats, fee, bio, and identity/credential documents. | 2, 2a |
| Verification pending | Track review; continue profile setup while credentials are pending. | 2a |
| Provider dashboard | Set online/offline/pause/break; see live queue, today's earnings, scheduled items, incoming in-person requests; accept/decline; manage channel; open patients/EHR access log. | 12 |
| Live queue console | See ordered queue and ready patient; call next patient or start chat; answer wake-up alert; complete consultation and advance queue. | 5a, 12 |
| Consultation room and post-consultation | Use selected video/audio/chat format; document consultation; complete visit; issue prescription and/or request labs when permitted; show patient receipt and follow-up. | 5a, 8, 9, 10 |
| In-person request and schedule | Review patient's reason and requested slot; accept or decline; manage booked visits and follow-ups; publish availability for future requests. | 5b, 12 |
| Patient record | Review access-logged patient EHR and append consultation information; view prescriptions/labs when permission allows. | 8, 12 |
| Earnings | Separate pending from available amount; inspect gross fee, commission, net earning; request withdrawal to bank or mobile money. | 17c |
| Emergency provider view | Receive nearby/on-call emergency alert; accept case; open nearby facilities and share location. | 11 |
| Channel management | Create and publish public/private channel; post updates; review members, join requests, and analytics. | 7 |
| Account context and affiliation | Switch between personal provider role and an affiliated entity admin role when granted; return to provider account. | 13c |

### Nurse or nurse aid

| Screen or surface | Main interactions and outcomes | Source stage |
| --- | --- | --- |
| Provider role selection and details | Choose Nurse or Nurse Aid; enter license tier, service area, offered services, fee, and identity/certification documents. | 2, 2b |
| Verification pending | Track review; continue profile setup while pending. | 2b |
| Nurse profile | Show bio, offered services, availability calendar, and rating. | 6 |
| Nurse booking request and visit status | Review request with masked location, brief reason, fee, and preferred time; accept/decline; after acceptance authorize payment before exact address is released; track route/ETA; confirm arrival with code; complete visit and show receipt/rating/rebook. | 6, 6a |
| Nurse in-app consultation | Handle virtual consultation using the doctor queue/format-aware calling pattern; payment is captured at queue join and interruption follows the shared wallet resolution. | 6, 17b |
| Cancellation/no-show resolution | Before departure release hold; after departure apply stated travel-stage policy; for provider no-show release hold and offer another nurse or reschedule. | 6b |
| Emergency provider view | Receive emergency alert, accept case, view facilities, and share location. | 11 |
| EHR limited access | Source permits possible limited read/append for vitals but leaves permissions open. Do not expose EHR actions until that policy is decided. | 8, 18 |

### Entity admin (hospital, clinic, surgery, or other organization)

| Screen or surface | Main interactions and outcomes | Source stage |
| --- | --- | --- |
| Entity details and verification | Enter organization details, address, services/departments, and contact; upload required license and identity documents; submit and track review. | 2, 2c |
| Facility dashboard | Manage services/departments, booking calendar, staff, affiliations, channel, and incoming booking queue; confirm, reschedule, or decline. | 14 |
| Staff invitation and roster | Find practitioner or invite by email/phone; choose Staff or Admin; send invitation; manage team. | 13a |
| Entity association management | Invite another entity; choose association type if supported; manage pending/active/declined associations. | 13d |
| Lab bookings and results | Confirm lab slot; upload PDF or structured result; route result to patient record and requesting doctor. | 10 |
| Facility profile and team | Show affiliated practitioners and partner organizations; open public affiliation links. | 13e |
| Prescription inbox, if facility has pharmacy department | Receive prescriptions and quote/fulfill using the pharmacy flow. License requirements for such departments are unresolved. | 13g |

### Pharmacy

| Screen or surface | Main interactions and outcomes | Source stage |
| --- | --- | --- |
| Pharmacy details and verification | Enter registered name, license, address/map pin, delivery radius or pickup-only setting, contact; upload pharmacy license. | 2, 2d |
| Pharmacy dashboard | Open prescription inbox, product catalog, orders, and channel management. | 15 |
| Prescription inbox and quote builder | Review incoming prescription (patient identity anonymized until accepted or per policy); set item prices, availability/substitution; send quote. | 9 |
| Product catalog | Add OTC product with name, price, stock, category, and image. | 15 |
| Order fulfillment | Update preparing, ready, dispatched, and delivered; decrement inventory on confirmation. | 9, 15 |
| Channel management | Create/manage pharmacy channel and service/product route. | 7, 15 |

### Platform admin

| Screen or surface | Main interactions and outcomes | Source stage |
| --- | --- | --- |
| Provider review decision | Receive submissions for compliance review; inspect provider evidence; approve or reject; provider sees resulting status. The source describes the decision but no dedicated screen, field set, reviewer permissions, or appeal flow. | 2, 2a–2d, 18 |
| Commission policy configuration | Source describes a shared admin-configurable rate and a policy-locked 10% doctor/allied rate, but does not define a platform-admin screen or authorized roles. Treat this as an unresolved administrative surface. | 17c |

No other platform-admin console, moderation tools, or operational screens are specified in the source map. They are not included as designed features here.

## Recurring interaction patterns

Patterns below are named once. States describe the UI response when the source does not prescribe a specific presentation; exact recovery actions should be confirmed during feature design. “Restricted” means a permission, verification, eligibility, or privacy boundary blocks an action.

| Pattern | Owning contexts | First source stage | Loading, empty, error, offline, restricted states |
| --- | --- | --- | --- |
| Session entry and persistent mode switch | Patient; doctor/allied; nurse; entity admin; pharmacy | 1 | Loading: session check; empty: new account with role choice; error: explain sign-in failure and retry; offline: retain cached session shell and defer requests; restricted: show only modes/affiliations granted to the account. |
| Patient profile and medical basics | Patient | 3 | Loading: save/restore progress; empty: optional medical section is clearly skippable; error: identify field and retain entered values; offline: preserve draft locally and show unsynced state; restricted: do not expose medical details outside the patient’s authorized record. |
| Provider verification wizard | Doctor/allied; nurse; entity admin; pharmacy; platform admin reviewer | 2 | Loading: save/submit progress; empty: explain which evidence is required; error: identify invalid/missing evidence and allow replacement; offline: retain draft and uploads as pending sync; restricted: pending/rejected providers cannot use gated provider actions, while profile setup remains available. |
| Context dashboard and navigation | Doctor/allied; nurse; entity admin; pharmacy | 6, 12, 14, 15 | Loading: section-level placeholders; empty: next useful action per section; error: local retry without hiding other sections; offline: label stale queue/bookings and disable unsafe actions; restricted: hide or explain capabilities denied by role/verification. |
| Provider discovery card and filters | Patient | 5, 6, 16 | Loading: preserve selected filters; empty: explain no matches and offer filter changes; error: retry search; offline: show saved/last-known results as stale, disable live booking; restricted: only show providers/services available to the patient’s location and eligibility. |
| Queue position tracker | Patient | 5a | Loading: show joining state; empty: queue has ended or no active booking with next step; error: reconnect without implying position is lost; offline: preserve last position and clearly mark it stale; restricted: show booked patient’s own position only. |
| Live queue console | Doctor/allied; nurse in-app consultation | 5a, 6, 12 | Loading: synchronize server queue; empty: idle state and online/pause controls; error: show connection loss and prevent duplicate call; offline: preserve last-known list, mark stale, disable call/complete; restricted: only assigned/authorized patient data and allowed format actions. |
| Consultation room and completion | Patient; doctor/allied | 5a | Loading: show call/chat connection state; empty: no session until provider starts; error: reconnect or return to interruption resolution; offline: explain media/chat loss and preserve safe notes; restricted: only assigned participants and permission-enabled prescription/lab actions. |
| Scheduled slot picker and request | Patient; doctor/allied; entity admin | 5b, 10 | Loading: refresh availability; empty: no open slots with alternate dates; error: slot could not be reserved, refresh before retry; offline: disable request/payment and retain reason; restricted: block unavailable or unauthorized service types. |
| Home-visit booking and travel hold | Patient; nurse | 6a | Loading: show booking/authorization progress; empty: no eligible nurse or no active visit; error: explain authorization or booking failure; offline: keep emergency call access, mark visit data stale; restricted: show only service area and nurse capabilities permitted. |
| Status timeline | Patient; doctor/allied; nurse; entity admin; pharmacy; platform admin | 2, 5a, 5b, 6a, 9, 10, 17b | Loading: show known last state; empty: no trackable item yet; error: retain last confirmed state and retry; offline: label last update time and stale status; restricted: omit private clinical/financial details while keeping the allowed status visible. |
| Payment sheet and method selector | Patient; nurse; doctor/allied; entity admin; pharmacy | 5a, 5b, 6a, 9, 10, 16, 17 | Loading: lock duplicate submit and show processing; empty: explain no eligible method and offer add method; error: state payment failed and offer retry/alternate method; offline: do not claim payment succeeded, preserve booking grace rules; restricted: show only methods/currencies/payment actions eligible for this transaction. |
| Patient wallet balance and transaction history | Patient | 17a | Loading: show cached balance with as-of time; empty: zero balance and top-up action; error: keep last confirmed balance labeled stale; offline: show cached history and disable top-up/spend; restricted: clearly state spend-only/no withdrawal rule. |
| Provider earnings and payout | Doctor/allied; nurse; entity admin; pharmacy | 17c | Loading: show as-of time; empty: no settled/pending earnings and explain completion rule; error: retain last confirmed balances; offline: disable withdrawal and label data stale; restricted: only account holder/admin with permission sees payout details. |
| Interruption and cancellation resolution | Patient; doctor/allied; nurse | 6b, 17b | Loading: reconcile booking/payment state before actions; empty: not applicable after resolution; error: preserve paid/held status and provide support path; offline: present cached explanation and keep emergency action available; restricted: show only actions allowed for the responsible party and current state. |
| EHR summary and clinical access | Patient; doctor/allied; nurse (limited policy unresolved) | 8 | Loading: mask sensitive fields until needed; empty: explain how to add records; error: keep sections distinct and retry; offline: show explicitly stale cached information only if permitted; restricted: enforce consent, role, and access-log boundaries. |
| Document upload and result attachment | Patient; doctor/allied; nurse; entity admin; pharmacy | 2, 8, 10 | Loading: per-file progress; empty: accepted file guidance; error: identify failed file and allow retry; offline: keep local pending upload state; restricted: reject unsupported file/action or unauthorized record attachment. |
| Record sharing and consent | Patient | 8 | Loading: identify selected recipient and record set; empty: no available recipient/record; error: do not imply a share occurred; offline: queue only with explicit pending status or require reconnect; restricted: do not share without explicit scope/recipient authorization. |
| Prescription and pharmacy quote loop | Patient; doctor/allied; pharmacy; entity admin with pharmacy department | 9, 13f, 13g | Loading: show routing/quote state; empty: no prescription or no pharmacy quote yet; error: explain send/quote/payment failure; offline: preserve draft/status and block payment; restricted: prescription actions only when permitted, with identity masked per policy. |
| Lab request and result workflow | Patient; doctor/allied; entity admin | 10 | Loading: show request/booking/result progress; empty: no lab requests or no facility offers test; error: retain request and retry; offline: mark last known booking/result stale; restricted: only authorized requester/facility/patient sees clinical details. |
| Emergency directory and alert | Patient; doctor/allied; nurse | 11 | Loading: show immediate call numbers without waiting for map; empty: retain national/ambulance call actions; error: explain location lookup failure while preserving dial action; offline: one-tap native dial and cached emergency contacts remain available; restricted: location sharing requires an explicit action and recipient. |
| Channel discovery, membership, and publishing | Patient; doctor/allied; nurse; entity admin; pharmacy | 7 | Loading: show feed state; empty: suggest discovery or first post; error: retry feed/post without losing draft; offline: show last feed timestamp and hold draft; restricted: private channel content/actions follow approval and membership. |
| Entity roster and association invitation | Doctor/allied; nurse; entity admin; platform admin only if later specified | 13a, 13b, 13d | Loading: resolve invite/account status; empty: explain no staff/associations yet; error: preserve invite draft and identify invalid recipient; offline: do not claim invitation sent; restricted: only entity admins invite, and permission tier is explicit. |
| Account context switcher | Doctor/allied; entity admin; any multi-role account | 0, 13c | Loading: verify target context; empty: show only the current role when no other mode exists; error: remain in current context; offline: don't switch to a context requiring fresh authorization; restricted: list only active roles and Admin affiliations. |
| Service catalog and booking operations | Patient; entity admin; doctor/allied | 5b, 10, 14, 16 | Loading: show availability state; empty: guide provider to add a service or patient to broaden search; error: keep current booking state and retry; offline: disable confirmation/payment; restricted: expose only published services and authorized management actions. |
| Pharmacy catalog and fulfillment | Patient; pharmacy; entity admin with pharmacy department | 9, 13g, 15, 16 | Loading: show stock/fulfillment update state; empty: no products/orders and next action; error: preserve order status and retry; offline: do not promise stock or delivery state; restricted: pharmacy-only inventory changes and prescription eligibility apply. |
| Marketplace cart and checkout | Patient; pharmacy; entity admin; doctor/allied; nurse | 16, 17 | Loading: reconcile current prices/stock before pay; empty: suggest available service/product categories; error: retain cart and explain changed/unavailable line; offline: preserve cart and block checkout; restricted: checkout only for listed, eligible products/services. |
| Platform review decision | Platform admin; provider applicant | 2, 18 | Loading: show submission status; empty: no pending reviews; error: preserve reviewer decision draft and avoid duplicate decision; offline: prevent approval/rejection until recorded; restricted: reviewer permissions and evidence access are not defined in source and must be decided before design. |

## Shared contract versus context differences

### Keep identical across contexts

- Page hierarchy, spacing logic, heading levels, control sizing, keyboard focus, form feedback, and loading/error language.
- A status is always visible with a plain-language label, last-update time when it can go stale, and the next permitted action.
- Money always carries an ISO currency code and separates amount, status, and action. Patient spend-only wallet funds and provider withdrawable earnings are never visually conflated.
- Verification uses one shell: details, evidence upload, submission, pending review, and active/rejected result.
- Provider type and identity are visible before booking or payment; verification status is presented consistently.
- Sensitive health details stay masked until the user takes an authorized action; every sharing action names the recipient and the records involved.
- Emergency calling remains reachable and works when data service is unavailable.
- The same named action uses the same label and outcome wherever it appears.

### Vary by context

- **Data:** specialty, license tier, service area, fee/currency, offered formats, department, stock, queue position, clinical record, order contents, and organization affiliations.
- **Available actions:** prescribing and lab requests follow permission flags; a nurse's service and EHR permissions differ from a doctor's; only entity admins invite/manage a team; pharmacy users quote and fulfill; platform reviewers approve/reject only if granted authority.
- **Operational state:** queue readiness for virtual care; doctor-confirmed time slots for physical visits; nurse travel, masked address, and authorization/capture; pharmacy quote and fulfillment; facility capacity and lab results.
- **Privacy:** patient identity in pharmacy inbox, clinical details in queues, and staff/admin affiliation are governed by the source's explicit masking and visibility rules.

## Source decisions to carry forward

- Whether allied health roles can request labs, and whether that varies by jurisdiction.
- Whether Nurse Aid verification requirements differ from nurse licensing.
- Which nurse/nurse-aid roles can read or append limited EHR data.
- Whether psychologist/counselor, dentist, optometrist, and psychiatrist role placement is as shown or needs a separate type.
- Whether wallet refunds need a legally required cash exception.
- Whether both Partner and Managed entity associations exist at launch.
- Whether pharmacy departments inside clinics/hospitals require separate pharmacy license verification.
- Prescription patient-identity masking policy and the complete platform-reviewer permission/evidence model.
- Platform-admin screens are not defined beyond review decisions and commission-policy notes.
