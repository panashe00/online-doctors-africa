# ODA design constraints and open questions

This document separates confirmed brief constraints from assumptions and decisions that need an answer. The primary behavior source is `docs/system-design.md`; its original journey map is `docs/system-design.pdf`.

## Confirmed for this design stage

- **Product:** Online Doctors Africa connects patients with doctors and allied health professionals, nurses/nurse aids, hospitals/clinics, labs, and pharmacies.
- **Contexts:** patient; doctor/allied health; nurse/nurse aid; entity admin; pharmacy; platform admin.
- **Accessibility target:** WCAG 2.2 AA. Text contrast is measured against the WCAG 2.2 AA 4.5:1 normal-text requirement and 3:1 large-text/non-text requirement. Keyboard focus, semantics, and reduced-motion behavior are included in the specimens.
- **Health trust:** show provider verification and service identity before a transaction; distinguish emergency help from ordinary care; keep emergency calling available offline; do not expose sensitive clinical details before an authorized action; make sharing scope and recipient explicit.
- **Money trust:** show currency with every amount; distinguish patient spend-only wallet funds from withdrawable provider earnings; surface pending, held, available, paid, and refunded states rather than implying completion.
- **Brand assets:** `docs/brand/logo.jpeg` is present. It shows the ODA name and a green/teal stethoscope mark on a textured light background. No brand guide, typeface, palette, or icon system is present in `docs/brand/`; the logo file is treated as a reference, not embedded into a specimen.
- **Output boundary:** this stage produces design documents and standalone static HTML specimens under `docs/design/`; no application code or other project documents are in scope.

## Working assumptions for the specimens

| Topic | Assumption used now | Confirmation needed |
| --- | --- | --- |
| Devices | Mid-range Android browsers and limited bandwidth are the baseline. Specimens use a 360 px mobile canvas and reflow for larger screens. | Confirm minimum supported viewport and whether iOS/desktop must be first-class at launch. |
| Connectivity | Network may be slow or interrupted. Emergency dial actions remain usable without data; live booking/payment actions show pending or unavailable states rather than false success. | Confirm offline cache policy for EHR and booking status, especially whether any clinical details may be cached. |
| Languages | English copy only for this design pass. Language choice and translation behavior are not specified. | Which languages must launch, and should users select a language or follow device settings? |
| Brand | Treat the logo as a reference asset only; the three directions are explorations, not an extension of an approved brand system. | Is there a client-approved palette, typeface, photography style, or logo usage rule outside `docs/brand/`? |
| Accessibility | WCAG 2.2 AA is the target for contrast and interaction design. | Confirm any local accessibility or assistive-technology requirements beyond WCAG 2.2 AA. |
| Regulatory marks | No required marks or disclaimer copy were found in the design brief or journey map. No marks will be invented. | Which regulator/license marks, privacy notices, medical disclaimers, or payment disclosures must appear, and where? |
| Health-content trust and safety | Use plain, non-diagnostic language; identify the licensed provider and verification state; keep urgent emergency actions distinct; do not imply that a marketplace listing is a clinical recommendation. | Confirm required emergency disclaimer, crisis/suicide escalation copy, clinical-content review policy, and handling for minors/guardians. |
| Currency display | Use ISO currency code alongside every amount; show sample USD amounts without a conversion rate. The product supports USD and ZiG. | Confirm preferred user-facing formats for USD and ZiG and whether locale controls decimal/grouping style. |
| Motion and assets | No remote font or image dependency; type and icons use local/system fallbacks and inline/static treatments. | Confirm whether the logo may be used on dark backgrounds and whether its source file has a higher-resolution variant. |

## Source questions that affect UI behavior

These are open in the journey map and remain open here. The specimens avoid making policy decisions from them.

1. Which allied health roles may request lab work, and does that vary by region?
2. Do Nurse Aids have a lighter verification requirement than nurses?
3. May nurses/nurse aids read or append limited EHR data, such as home-visit vitals?
4. Should wallet refunds have a cash-refund exception for account closure or formal disputes?
5. Should entity associations support both Partner and Managed permissions on day one?
6. Does a clinic/hospital pharmacy department require its own pharmacy license verification?
7. What privacy rule governs patient identity in a pharmacy's prescription inbox?
8. What platform-admin roles, review evidence, decision reasons, and appeal path are required? The source map does not define an admin console.

## Direction review checklist

- Body text and important control combinations meet 4.5:1; large text and essential non-text controls meet 3:1.
- Color is not the only status signal; status names and icons/shape cues accompany it.
- Mobile specimens remain legible at 360 px without horizontal page scrolling.
- Focus is visible; forms use labels; headings are hierarchical; reduced-motion preference is respected.
- Critical care, queue, booking, payment, and health-record states have plain-language outcomes.
