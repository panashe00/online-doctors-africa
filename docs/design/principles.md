# ODA design principles

## 1. Make money unambiguous

Do show integer minor-unit amounts with their currency and label pending, held and available funds. Don't present a held amount as a completed charge.

## 2. Show the current state and next action

Do name each booking, payment and verification state in text and show the next permitted action. Don't rely on colour alone or imply a successful action while a request is pending.

## 3. Keep clinical information private in lists

Do mask sensitive fields until an authorized user chooses to reveal them and record the access through the application audit path. Don't put diagnoses or full patient details in queue previews.

## 4. Keep emergency access within reach

Do provide a visible emergency entry in every shell and preserve native calling when connectivity is poor. Don't make someone wait for a map or a network response to call.

## 5. Show who provides care

Do display provider identity, specialty and verification status before booking. Don't imply that a recommendation is required or that an unverified provider is verified.

## 6. Preserve continuity across roles

Do reuse the same components, vocabulary and interaction states while changing available data and actions through configuration. Don't create a separate version of a control for each role.

## 7. Design for interrupted connections

Do show stale information with its last update and offer a clear recovery action. Don't claim that a payment, upload or clinical update succeeded before confirmation.

## 8. Put decisions beside their consequences

Do show the amount, recipient and consequence before a money movement or record share. Don't hide the effect behind a generic confirmation button.

## 9. Keep controls usable on small screens

Do provide visible focus, labelled controls and generous touch targets with a readable order. Don't compress essential actions into unlabeled icons or depend on hover.
