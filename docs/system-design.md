Components*Don’tTouch
Screen Name
Details about the screen
Page Section
Details about this specific section
Component
Notes about the component and how it’s functioned
Action Card
User Input
What are they inputing
Data Action
What is the system doing
Decision
MoSCoWtags
These tags are used to flag screens, components or
features that we...


Must have, Should have, Could have, Won’t have
M S C W
0.RoleModel
Readthis first --it governs every flow below
Two top-level modes, chosen at login/first-launch:
PrimaryUser(patient) -- the consumer of all services

ServiceProvider -- umbrella role with sub-types:

Doctor & Allied Health (unified role, see below)

Nurse

Nurse Aid

Hospital

Clinic

Pharmacy
Designnote: Onboarding Scenario: "Service Provider" as the mode name,with sub-text/icons for Dr / Hospital / Clinic /
Pharmacy / Nurse / Nurse Aid/ etc. 


A single account can plausibly hold both modes (e.g.a nurse who is also a patient) - mode switch should live in a persistent
top-level toggle,not require logout.
AlliedHealthUserRole/Model: In the data model,this isn't a separate role built from scratch -- it's the Doctor role with a
“can_prescribe” (and possibly “can_request_labs”) permissionflag, and the discovery screen/dashboard just swaps the label
from "Dr." to whatever the specialist's title is (Physiotherapist,Nutritionist,etc.) and the specialty tag.
Doctor&AlliedHealth—onerole,permissionflags,notseparatebuilds: Physiotherapist,Nutritionist,Psychologist/
Counselor,Occupational Therapist,Speech Therapist,and similar practitioners are not separate roles built from scratch --
they run on the exact same Doctor flow (discovery card,live queue,booking,consultation room,EHR write access,channel
management,dashboard,earnings,follow-up scheduling).Onlythetitle/specialtylabeldisplayedchanges(e.g.
"Physiotherapist" instead of "Dr."),andapermissionflagcontrolsprescribing:


can_prescribe(boolean)-- on for Doctor, Psychiatrist; off by default for Physiotherapist, Nutritionist, Speech Therapist, OT,
Counsellor, etc.

can_request_labs(boolean) -- ❓OPEN QUESTION FOR THE TEAM: should this be doctor-only, or should some allied roles
get it too (e.g. a Nutritionist ordering bloodwork, a Physiotherapist referring for an X-ray/MRI)? This is realistic in actual clinical
practice, so we can’t don't hard-bundle it with can_prescribe.\


Letsdecideasitsownflagoncetheteam'salignedonwhichalliedrolesshouldhaveitandwhetherthatvariesbyregion/
regulation.TEAMQUESTION???
SharedcapabilitiesacrossallServiceProvidersub-types:  

Create a Channel (public or private)

List Products/Services for sale/booking

Receive bookings/orders + in-app payment

Provider profile + verification badge
Role-specificcapabilities:
Role
Doctor & Allied Health
Nurse / Nurse Aid
Hospital
Clinic
Pharmacy
Unique features
Live queue dashboard, consultations, EHR write access -- see unified model below
Home-visit / callout booking, simpler consult flow, no prescription authority (configurable)
Multi-department service listing, facility booking (beds, surgery slots), staff roster
Service listing, appointment booking, smaller-scale than hospital
Prescription inbox, quoting, order fulfillment, in-app payment collection
Backendimplication(devsmayignoremyopinionofbackendimplications): 

one provider_type=doctor_allied_healthtable/model with a specialtyfield (Doctor, Physiotherapist, Nutritionist, Psychologist,
etc.) and the two permission flags above -- not a fork of the schema per specialty.

Psychiatrist and whether Dentist/Optometrist sit inside this same group vs. as their own top-level roles are still open --
flagged for a follow-up decision, not resolved in this draft
0
ODAAppMap/Flow&SystemDesign
1.AuthenticationFlow
Universal --same for Primary User &Service Provider entry
Register
See System DesignFlow/Map-- 


Regards’ Ovain
01
17 .Payments&In-AppWallet
Cross-cuttingcomponent,referencedeverywhere above
COMPONENT: PaymentSheet--reusedacrossDrbooking,nursebooking,
prescriptions,labbookings,marketplacecheckout

COMPONENT: Paymentmethodselector-- In-AppWalletbalance(shownfirstif
funded),Card(Visa/Mastercard),MobileMoney(EcoCashandsimilar)

INPUT: Newcarddetails/mobilemoneynumber(ifadding)

ACTION: "PayNow"

DATA: Paymentgatewaycall(card/mobilemoney)orwalletledgerdeduction(if
payingviawallet)→success/failure→updaterelevantorder/bookingstatus

DATA: Gateway:ZBBank'sSmile&Pay--handlesVisa/Mastercard/ZimSwitch/
mobilewalletprocessing;allpaymentssettleintoODA'scentralmerchantaccount
first(see17c)

DECISION: Paymentfails?

Y es →retry/alternatemethodprompt

Y es,repeatedly→holdbookingforagracewindowbeforereleasingtheslot/
queueposition
17
Onset--
SCREEN: Splash
logo, auto-checks for existing session
DATA:
C heck for valid session token → if valid, skip to
Home (role-based)
Welcome
value prop carousel (optional), two CTAs
17a.In-AppWallet
Patient --non-withdrawable)
SCREEN:Wallet(accessiblefromHomeandProfile)


SECTION: Balancedisplay(large,prominent)

ACTION: "TopUp"

INPUT: Amount

COMPONENT: Fundingmethod--cardormobilemoney,viaZBBankSmile&Pay

ACTION:"ConfirmTop-Up"

DATA: Paymentgatewaychargesthefundingmethod→onsuccess,creditwallet
ledger

SECTION: Transactionhistory--top-ups,spends(consultation,prescription,lab,
marketplace),refunds-in,eachwithdate/amount/reference

Rules: walletfundsarespend-onlywithintheapp(consultations,prescriptions,
in-apppharmacypurchases,labbookings,marketplace)--notwithdrawabletoa
bankaccountorcard.Allrefunds(see17b)landhereaswalletcreditratherthan
reversingtheoriginalpaymentmethod.

Compliancenote(resolved): ZBBankisthebankingpartnerbackingboththis
walletandtheProviderEarningsWallet(17c)--alicensedbankpartnershipis
exactlywhatregulatorsexpectforstored-valueproducts,addressingtheearlier
e-moneylicensingflag.Note: Westillconfirmwhetheragenuinecash-refund
exceptionpathislegallyrequired(e.g.onaccountclosureorformaldispute)
alongsidethedefaultwallet-creditrefund.
17a
SCREEN: Channels
Discovery
list with live stats
SCREEN: Channel View
...
DATA: Track channel
DATA: Track channel membership, engagement
(future monetization hook -- sponsored posts, paid
subscriptions, boosted visibility)
SECTION: Tabs

"Public"/"My Channels"

/"Discover"
specialty, fee range, rating, shortest wait
SECTION: Channel feed
posts, updates, health tips
SECTION: Channel Info tab
...
(from Channel Info) → routes to that provider's bookable
services (Doctor → booking/queue; Clinic/Hospital → service
list; Pharmacy → product catalog) COMPONENT: Channel Card
Provider name, type (Dr/Hospital/Clinic/Pharmacy/
Nurse), member count, public/private badge
ACTION: Tap channel

→ Channel View
DECISION:

Channel is private?
Y es → ACTION: "Request to Join"→ DATA: provider
approves/declines

No → ACTION: "Join"(instant)
ACTION: "View Services"
7 . Channels (Public & Private)
M
Create Account
Log In
17b.BookingInterruption

&Resolution
(Doctor Booking,Nurse in-appconsult,andany queue/schedule-basedvirtual service)
Payment is capturedinfull at the moment ofbooking(e.g. "JoinQueue"),not just
authorized--so bothno-show directions needa clear resolutionpathrather thana
silent forfeit. Note: home-visit nurse bookings use a different model (authorize-then-
capture,see §6a)since physical travel time changes the riskprofile --this section
covers virtual/instant services only.
DECISION:Whatcausedtheinterruption?
D octor doesn't show /goes offline mid-queue

Patient misses their countdownwindow (after retry,per .4/.12 queue logic)
SCREEN:BookingInterrupted
Plain-language explanation of what happened (not blaming either party)
ACTION:"ReschedulewithsameDr"→rejoinsthequeue(orbooksafollow-upslot)
atnoadditionalcharge--already-paidfeecarriesover

ACTION:"ChooseanotherDr--samefee"→routestoDoctorDiscoverypre-filtered
tothesameconsultationfeetier;already-paidamountcarriesovertothenew
booking,norepaymentneeded

ACTION:"RefundtoWallet"→ DATA:creditthefullconsultationfeetothepatient's
in-appwalletbalance
Policy:fullwalletrefundregardlessofwhichsidecausedthemiss--nopartial/forfeit
logic.Sincewalletcreditisn'tcashleavingthebusiness,beinggenerousherecosts
nothingandavoidsmessyfault-attributiondisputes.
17b
SCREEN: Login
TO ATTEND LATER
COMP: Mode pre-select toggle
"I'm a Patient"/"I'm a Service Provider" 

(can change later)

SCREEN: Register
Details about the screen
COMP: Mode pre-select toggle
"I'm a Patient"/"I'm a Service Provider" 

(can change later)

Patient
Patient
Marketplace info:
(hospital/clinic/pharmacy services & products)
Service Provider
Service Provider
Service Provider
Registration
Details about the screen
COMP: sub-role cards
Grid/list of sub-role cards, each with icon + short
description:
Action | Tap a card  
proceeds to that role's specific 

verification flow below
Doctor & Allied Health
Doctors, Physiotherapists, Nutritionists, Psychologists,
and other specialists
Nurse
...
Nurse Aid
...
Hospital
...
Clinic/Surgery
...
Pharmacy
...
Patient Registration
Details about the screen
SCREEN: Patient Onboarding
INPUT: Date of birth

INPUT: Gender

INPUT: Location (auto-detect + manual override)

INPUT: Emergency contact (name + number)

COMPONENT: Optional profile photo upload
Continue
SCREEN 2:

optional, skippable
SCREEN: Onboarding — Medical Basics (optional,
skippable)

INPUT: Known allergies

INPUT: Chronic conditions

INPUT: Current medications
Data Action
Create EHR baseline record
Skip for now / Save & Continue
SCREEN: Home
Details about the screen
SECTION: Emergency banner
always-visible quick access to Emergency Directory
SECTION: Quick actions grid
always-visible quick access to Emergency Directory
ACTION: Book a Doctor
ACTION: Find a Nurse
ACTION: My Prescriptions
ACTION: My Records (EHR)
ACTION: Lab Requests
ACTION: Browse Channels
ACTION: Marketplace
SECTION: 

Upcoming bookings (if any)
Section Appears only when user has any upcoming...
SECTION:

Suggested/nearby

providers carousel
Section Appears only when user has any upcoming...
COMPONENT: Bottom nav
Home, Channels, Bookings, Records, Profile

2. Service Provider Registration-- Sub-Role Selection & Verification
3. Primary User (Patient) Onboarding
4. Primary User -- Home Screen
ACTION: "Create Channel

(from Provider Dashboard)
INPUT: Channel Details
Channel name, description, cover image
COMPONENT:

Public/Private toggle
...
ACTION: "Publish Channel"
SCREEN: Channel
Management
Post composer, member list, join requests (if private),
analytics (views, joins, engagement
7 . Service Provider side -- Channel Management:
Data Action
Store selected provider_type on the account (multi-
select not allowed at this step -- one primary
provider type per registration pass;additional types
can be added later from Profile Settings, each
going through its own verification)
17c.Commission&

ProviderEarningsWallet
This is the platform's revenue mechanism. Unlike inDrive's driver-deposit model (a
workaroundfor casheconomies where the platform never touches the fare),ODA
already has full custody ofevery payment via the gateway —so the commissionis
takendirectly at the source,automatically,withno separate "pay to access clients"
steprequiredfrom providers.
DA T A: Commissionrate--sameadmin-configurablefieldforeveryprovidertype,
includingDoctor&AlliedHealth;currentpolicysetsDoctor&AlliedHealthatafixed
10% (technicallyadjustableinthebackendlikeanyotherrate,butnotintendedto
changewithoutadeliberatebusinessdecision--treataspolicy-locked,notcode-
locked)


DA T A: Onpaymentcapture,systemsplitsthefee:provider'sshare→pendingentryin
theirProviderEarningsWallet(separatefromthePatientWallet--thisoneisreal,
withdrawablemoney);platform'scommission→PlatformRevenueledger


DA T A: Splitonlyfinalizesatservicecompletion--"CompleteConsultation"(Doctor/
AlliedHealth,§12),"VisitComplete"(Nursehomevisit,§6a),orequivalentcompletion
actionforotherprovidertypes.Ifabookingisinterruptedandrefundedtothe
patient'swalletinstead(§17b),thependingsplitiscancelled--noproviderpayout
andnoplatformcommissionareevercreatedforaservicethatwasn'tdelivered.


SCREEN: Earnings(ineveryProviderDashboard--.12,.14,.15,andnurseequivalent)


SECTION: Availablebalance(settled,readyforpayout)vs.Pendingbalance(stilltied
toactive/incompletebookings)


SECTION: Transactionhistory--perbooking:grossfee→commissiondeducted→
netearned


ACTION: "Withdraw"(manual,on-demand,inadditiontothescheduledbatchbelow)
-- INPUT: amount,payoutmethod(bankaccountorSmileCash/mobilemoney)
17c
Doctor & Allied Health --
Registration
Details about the screen
SCREEN: Provider Details
I NPUT: Specialty (dropdown: Doctor --General/
Specialist [pick specialty], Physiotherapist,
Nutritionist, Psychologist, Occupational Therapist,
Speech Therapist, etc.)

INPUT: Professional license/registration number

INPUT: Years of experience

INPUT: Qualifications/credentials (text or structured
list)

COMPONENT: Upload license/certification
document(s)

COMPONENT: Upload ID/passport (identity
verification)

INPUT: Consultation fee (default, editable later -- per
format if the team decides fees should vary, see 5's
open question)

COMPONENT: Consultation formats offered --
Video, Audio, Chat, In-Person (multi-select;drives
which format badges show on the Doctor Card and
which options a patient can pick at booking)

INPUT: Bio/about

COMPONENT: Profile photo upload

CTION: "Submit for Verification"
Action: Submit
Data Action
DATA: Set account status = pending_verification,
flag can_prescribe per specialty default (editable by
admin on approval), notify admin/compliance team
SCREEN: Verification Pending
W e're reviewing your credentials, typically 24–48
hrs"+ status tracker
Action: Continue to Profile
Data Action
Allow Service Provider to continue to Profile and
setup other thing while they await verification.
2a. Doctor & Allied Health -- Registrationn
SCREEN: Nurse
Discovery
Map + list toggle
SECTION: Filters
distance, specialty (wound care, home visit, elderly
care, etc.), rating, fee
COMPONENT:

Nurse/Nurse Aid Card
Distance, availability, fee, rating, "home visit"vs "in-
app consult"badge
SECTION: Quick actions grid
always-visible quick access to Emergency Directory
ACTION: Book a Doctor
SCREEN: Doctor
Discovery
list with live stats
SECTION: Filters
specialty, fee range, rating, shortest wait, *Online only
COMPONENT: Doctor Card
online status, patients waiting, est. wait, avg duration,
fee, rating, format badges (Video /Audio /Chat /In-
Person -- doctor sets which they offer during profile
setup, 2a)
SECTION: Quick actions grid
always-visible quick access to Emergency Directory
Toggle,defaultoff-- when off (default), Offline
doctors stay visible but greyed out and sorted to
the bottom of the list, with "Notify me when online"
in place of "Join Queue";   
When the toggle is on. Offlinedoctorsarehidden
entirely.
NOTE:Two distinct booking types live under "Book
a Doctor," chosen by the patient or implied by the
doctor's offered format: Live Queue for virtual
consults, In-Person for physical visits.
6. Nearby Nurses
5. Doctor Booking (Queue System)+b -- Primary User side
PrimaryUserside
SCREEN: EHR Overview
list with live stats
SECTION:

Consultation history
Chronological, linked to each Dr Booking
SECTION: Diagnoses log
Diagnoses log
SECTION:

Vitals/measurements
if tracked
SECTION:

Uploaded documents
External records, scans
ACTION: "Upload Document"
INPUT: file picker, tag/category
ACTION: "Share Record"
DECISION:

share with which provider?
Share Prescriptions with Pharmacies
8. Electronic Health Records (EHR)
Nurse /Nurse Aid --
Registration
Details about the screen
SCREEN: Provider Details
I NPUT: Role (Nurse vs Nurse Aid — different
licensing tiers)

INPUT: License/registration number (Nurse Aid may
have a lighter requirement, e.g. certificate vs. full
license -- confirm with team)

INPUT: Service area/radius for home visits

INPUT: Services offered (wound care, elderly care,
injections, home monitoring, etc.)

COMPONENT: Upload certification document(s)

COMPONENT: Upload ID/passport

INPUT: Fee (per visit /per consult)
Action: Submit
Data Action
DATA: Set account status = pending_verification,
flag can_prescribe per specialty default (editable by
admin on approval), notify admin/compliance team
SCREEN: Verification Pending
W e're reviewing your credentials, typically 24–48
hrs"+ status tracker
Action: Continue to Profile
Data Action
Allow Service Provider to continue to Profile and
setup other thing while they await verification.
2b. Nurse/Nurse Aid -- Registration
ACTION:

Tap card→ Nurse Profile
SCREEN: Doctor Profile
bio, services offered,
availability calendar
Rating
DECISION: Service type?
always-visible quick access to Emergency Directory
In-app consult
same queue/booking pattern as Doctor flow (.5),
payment captured in full at Join Queue, same wallet-
refund resolution on interruption (.17b)
Home visit
...
Nurse Profile
ACTION:

Tap card→ Doctor Profile
17e.PaymentGateway

IntegrationNotes
(ZB Bank Smile & Pay) -ODA is integrating directly against ZB Bank's Smile & Pay API
(already in agreement) -- reference: app.theneo.io/payment-gateway/smile-pay/
overview. Structure per their docs:
Standard Checkout --singleInitiatePaymentcall,gatewayhoststhepaymentpage.
Simplesttointegrate,lesscontroloverin-appUI/branding.


Express Checkout --eachmethodembedsdirectlyinthePaymentSheet(.17),no
redirectoutoftheapp:

Innbucks--single-leg(Initiateonly)

EcoCash--single-leg(Initiateonly)

Omari--two-leg(Initiate→Confirm,likelyOTP/PIN)

SmileCash(ZB'sownwallet)--two-leg(Initiate→Confirm)

Visa/Mastercard--two-legviaMPGS,includesa3DSchallengestep(standard
bankauthenticationredirect/popup)


Utility endpoints available: CancelPayment(byorderreference),CheckPayment
Status,andaTestAccountssandboxforpre-launchtesting


Dev team action: pullexactrequest/responseschemasfromtheliveTheneo
reference--theaboveistheintegrationshape,notthefield-levelcontract.Thetwo-
legmethods(Omari,SmileCash,cards)needasecondconfirmationstepbuiltintothe
PaymentSheetUI;Innbucks/EcoCashcompleteinonecall.
17d
ACTION: Book a Doctor
SCREEN: Doctor Profile
full stats + bio + reviews
Rating
DECISION: Booking format?
Virtual --Video, Audio, or Chat (patient picks one, only
from formats this doctor offers)
Virtual In-Person
Doctor Profile
Backend Verification
Details about the screen
DoctorSide
SCREEN: Patient EHR
(Dr view)
Accessible during/after a booked consultation only
ACTION: "Add Diagnosis"
Chronological, linked to each Dr Booking
ACTION: "Add Note"
Diagnoses log
ACTION: "Issue Prescription"
→ routes to Prescription flow
ACTION: "Request Lab Test"
→ routes to Lab Request flow
DATA: EHR
DATA: All writes are timestamped + attributed to
the consulting doctor (audit log)
8. Doctor side: Electronic Health Records (EHR)
Hospital /Clinic --
Registration
Details about the screen
SCREEN: Facility Details
INPUT: Facility name, registered business name

INPUT: Business/facility registration number

INPUT: Physical address (map pin)

INPUT: Departments/services offered (initial list, can
expand later from Dashboard 14)

COMPONENT: Upload business registration/license
document

COMPONENT: Upload facility photos

INPUT: Admin contact person -- name, role, phone,
email
Action: Submit
Data Action
DATA: Set account status = pending_verification,
flag can_prescribe per specialty default (editable by
admin on approval), notify admin/compliance team
SCREEN: Verification Pending
W e're reviewing your credentials, typically 24–48
hrs"+ status tracker
Action: Continue to Profile
Data Action
Allow Service Provider to continue to Profile and
setup other thing while they await verification.
2c. Hospital / Clinic -- Verification
COMPONENT: Address field
Full address collected from patient, but only city/
area/zone is shown to the nurse at request stage, not
the exact address
DATA Payment: Nurse Payment
Payment is authorized at acceptance but only
captured at visit completion -- this is the
mechanism that actually avoids most refund
scenarios, not just the address-masking (see
rationale below).
DATA:Request sent
DATA: Request sent to nurse with masked location
+ reason + fee
INPUT: Patient Inputs
INPUT: Reason for visit /symptoms (brief)

INPUT: Preferred time window
ACTION: "Request Visit"
DECISION: Nurse accepts?
Declines → patient notified, prompted to try another
nearby nurse

Accepts → continue below
DATA: Authorize (hold) the visit fee
DATA: Authorize (hold) the visit fee on patient's
payment method or wallet -- not charged yet
ACTION: Nurse Accepts
DECISION:

Authorization successful?
No (insufficient funds/card declined) → prompt patient
to update payment method or top up wallet;nurse's
acceptance held briefly pending resolution
DATA: exact address released
Yes → DATA: exact address released to the nurse
(the commitment gate — protects the nurse from
wasted trips and the patient from exposing their
address to unconfirmed requests)
ACTION: Yes
SCREEN: Visit
Confirmed
nurse en route status, live map tracking, ETA
DATA: Visit marked "in progress"
DATA: Visit marked "in progress"
ACTION: Nurse taps

"Visit Complete" (at end of visit)
SCREEN: Nurse arrives
nurse en route status, live map tracking, ETA
COMPONENT: Arrival Code
Patient shows/reads a short code, nurse enters it in-
app to confirm visit start (rules out disputes about
whether the visit actually happened
DATA: Capture the held fee now
DATA: Capture the held fee now -- this is the only
point money actually moves, and it's also the
moment the commission split (.17c) calculates and
credits the nurse's Provider Earnings Wallet.  
Basically just reflecting the amount in the Nurse
Wallet.
SCREEN: Visit Complete
Rating, receipt, option to book same nurse again
6a. Home Visit Booking -- Hold-then-Capture Model
No → COMPONENT:
"Notify me when online"toggle (identical to the
option already offered on the greyed-out Discovery
card)
SCREEN: Queue
Confirmation
number, position, ETA, progress bar, chosen format shown
Virtual Consultation:
Live Queue + Format-
Aware Call Initiation
DECISION: Booking format?
Same status already visible on the Discovery card per .5
--this is that same state surfacing again on the Profile
screen, not separate logic, for patients who tap in
before deciding)
DATA:Payment
DATA: Full payment captured immediately (not a
hold see .17b for the resolution flow on interruption)
DATA: Doctor Wake-Up Alert
if the doctor is online but not currently in a
consultation (idle, or just finished one and hasn't
started the next), their device gets a prominent
alert that a patient is ready to be called -- delivered
as a system-level push, so it reaches them even
with the app closed or backgrounded, not just an
in-app banner. This is not a per-patient accept/
reject gate -- it's a reminder so an idle doctor
doesn't leave a ready patient waiting unnoticed.
Note: "Online"is the doctor's own manual toggle
(.12) and does not require the app to stay open --
that's the entire point of this alert plus the ringing
mechanism.
DECISION:

Patient reaches position #1?
Yes → patient is now "ready"-- no action needed from
them yet, they simply wait for the incoming call/chat
prompt
DECISION:

Patient reaches position #1?
Yes → patient is now "ready"-- no action needed from
them yet, they simply wait for the incoming call/chat
prompt
DECISION:

What format did this patient

choose?
Video or Audio → ACTION (Doctor side): "Call Next
Patient"→ DATA: triggers a real VoIP-style ring on the
patient's device -- full-screen incoming-call UI with
ringtone, Accept/Decline, works even if the patient's
app is closed or backgrounded (iOS: CallKit + PushKit;
Android: ConnectionService + high-priority FCM--
same mechanism WhatsApp/Signal use). This is the
piece that replaces a plain push notification;a banner
can be missed, a ringing call can't.

Chat → ACTION (Doctor side): "Start Chat"→ DATA:
opens a chat thread and sends a strong system-level
push to the patient (sound + badge, but no full-screen
incoming-call UI --a chat doesn't need one) so they
know their turn has come
DECISION:

Patient answers/responds within

the ring/countdown window?
Yes → SCREEN: Consultation Room --Video call, Audio
call, or Chat thread depending on chosen format  
No → grace period (one retry) → auto-skip → back to
end of queue or removed, per existing policy (.17b
handles the refund/resolution if this results in an
interruption)
SCREEN: Live Queue
real-time updates, patient can leave app open or close it
entirely;position updates continue server-side regardless
Yes → ACTION:

"oin Queue
DATA NOTE:Queue
Queue is shared across all formats for a given
doctor -- position is by join order, not split by
format, so one doctor doesn't run three separate
queues
Complete Consultation

From Dr Side
DATA: Doctor Completes
TAPS "Complete Consultation"for any format) →
log duration, update EHR, issue prescription if
applicable, next patient (if any) becomes "ready"
and the Doctor Wake-Up Alert /Call Next Patient /
Start Chat loop repeats 

SCREEN: Post-Consultation -- rating, receipt,
prescription link, follow-up booking option
5a. Virtual Consultation -- Live Queue +Format-Aware Call Initiation
ACTION: "Issue Prescription"

from consultation
Pharmacy receives & quotes:
...
COMPONENT: Prescription template --- drug name,
dosage, frequency, duration, notes

INPUT: Drug details (searchable formulary)

ACTION: "Send Prescription"

DATA: Prescription record created, linked to patient EHR
+ consultation
SCREEN: Prescription
Inbox
Pharmacy provider dashboard

COMPONENT: Incoming Prescription Card -- patient
(anonymized until accepted, or per policy), drug list,
timestamp

CTION: "Review & Quote"

SCREEN: Quote Builder -- line item per drug, price,
availability toggle (in stock /substitute /unavailable)

INPUT: Price per item, substitution notes

ACTION: "Send Quote"

DATA: Quote pushed to patient
Patient receives
SCREEN: My
Prescriptions
COMPONENT: Prescription Card -- drug list, issuing doctor,
date, status (unsent /quoted /fulfilled)

ACTION: "Download PDF"

ACTION: "Send to Pharmacy"

DATA: system checks the issuing provider's Affiliations (§13)
for any affiliated Pharmacy orgs, plus any affiliated Clinic/
Hospital that itself has an active pharmacy department

SCREEN: Choose Pharmacy -- affiliated pharmacies listed
first with a "✓ Dr Recommended"tag, followed by other
nearby/rated pharmacies;patient can select any of them
regardless of tag

DECISION: Choose pharmacy -- affiliated (tagged) or any
other from the list

DATA: Prescription forwarded to selected pharmacy's inbox
Patient reviews quote:
SCREEN: My
Prescriptions
SCREEN: Prescription Quote -- itemized price, total,
pharmacy details

DECISION: Accept quote?

No → decline /request another pharmacy

Yes → ACTION: "Pay & Confirm"

DATA: In-app payment processed (card/mobile money)

DECISION: Fulfillment method?

Delivery → INPUT: delivery address → DATA: order
routed to pharmacy for dispatch

Pickup → SCREEN: pickup confirmation code

SCREEN: Order Status -- pharmacy updates (preparing,
ready, out for delivery, delivered)
2d. Pharmacy --
Verification
Details about the screen
Pharmacy Details
I NPUT: Pharmacy name, registered business name

INPUT: Pharmacy license/permit number

INPUT: Physical address (map pin)

INPUT: Delivery radius /pickup-only toggle

COMPONENT: Upload pharmacy license document

INPUT: Admin contact person -- name, phone, email
Action: Submit
Data Action
DATA: Set account status = pending_verification,
flag can_prescribe per specialty default (editable by
admin on approval), notify admin/compliance team
SCREEN: Verification Pending
W e're reviewing your credentials, typically 24–48
hrs"+ status tracker
Action: Continue to Profile
Data Action
Allow Service Provider to continue to Profile and
setup other thing while they await verification.
9. Prescriptions (with Pharmacy quoting loop)
2d. Pharmacy -- Verification
18.Cross-CuttingNotes

fortheDevTeam
Singleaccount,multi-role: ausercanholdPrimaryUser+ oneormoreService
Providersub-rolessimultaneously.Modeswitchisapersistentcontrol,notare-login.


Channelsarethemonetizationsurfacetodesignfornow,buildlater: structurethe
schemaso"boostedvisibility,""paidchannelsubscriptions,"and"sponsoredposts"
canbeaddedwithoutaschemamigration(e.g.achannel_tierfieldfromdayone,even
ifunused).


EHRwriteaccessisdoctor-only, butnurses/nurseaidsmayneedlimitedread/append
rights(e.g.vitalsfromahomevisit)--flagthisasapermissionsdesigndecision,not
anoversight.


Prescription→Pharmacyquotingloopiseffectivelyitsownmini-marketplace
transaction-- reusethePaymentSheetcomponentratherthanbuildingaparallel
paymentpath.


EmergencyDirectorymustdegradegracefullyoffline -- one-tapcallfunctionsshould
workevenwithapoor/nodataconnection(nativedialerintent,notin-appVoIP-only).


Queuesystem(.5a/.12)replacesfixedtimeslotsastheprimaryDrbookingmethod
forvirtualconsults, whilein-personvisits(.5b)stayslot-basedsincephysical
capacityhastobeactivelyconfirmed— thesearetwocoexistingbookingtypes,nota
fullreplacement.


VoIP-stylecallringing(.5a)isrealnativeengineering,notaquickpush-notification
tweak --CallKit+PushKitoniOSandConnectionService+high-priorityFCMon
Android. It'sawell-documented,solvedproblem(sameapproachWhatsApp/Signal
use),butit'sadedicatedbuilditem,notabyproductofyourregularnotification
system.
18
Note:
Note for the team: all four verification sub-flows
share the same shell (details form → document
upload → submit → pending → admin decision →
active/rejected). Build this as one reusable
"Provider Verification"component with a config per
provider_type (which fields, which documents
required) rather than four separate screens, keeps
this consistent as we add roles later.
DECISION:

When did the cancellation

happen?
Before nurse departs (patient or nurse cancels) →
release the hold in full, no charge, no wallet-refund
needed since nothing was captured 

After nurse has already started traveling, patient
cancels → DATA: small cancellation fee captured
(configurable threshold, e.g. past X minutes/km into the
trip — tune once live), remainder of the hold released 

Nurse no-shows /cancels after departing → release
hold in full, patient shown a resolution screen: "Find
another nurse nearby"or "Reschedule for later"(same
pattern as §17b, no wallet credit needed since nothing
was charged)
Why this design avoids

most refunds:
unlike the Doctor queue (§5), where payment is
captured immediately because the "service"(a virtual
queue slot) is essentially instant, a home visit has real
travel time and physical no-show risk -- so holding the
charge until the visit is confirmed complete removes the
need for a refund in the vast majority of cancellation
cases. The wallet-refund system from .17b remains the
fallback for the cases where a partial capture did
happen (e.g. the cancellation fee scenario, if a dispute
arises).
6b. Cancellation & No-Show Handling
12.Doctor&AlliedHealth

Dashboard
(ServiceProvidersub-role)
SamedashboardforDoctor,Physiotherapist,Nutritionist,Psychologist,OT,Speech
Therapist,etc.--screenisidenticalacrossallofthem,withthespecialtylabel
swappedandprescription/labactionsshownorhiddenperthecan_prescribe /
can_request_labs flags(see.0).
SCREEN:ProviderDashboard(Home)


SECTION: Statustoggle-- Online/Offline,Pause,BreakMode


SECTION: LiveQueue(seedoctor-journey.mermaidforfulldetail)


DATA: DoctorWake-UpAlert--fireswhenonline+ idle(notinconsultation)+ atleast
onepatientisready(position#1) -- deliveredasasystem-levelpushsoitreachesthe
doctorevenwiththeappclosed,notjustwhileit'sopen


ACTION: "CallNextPatient"/"StartChat"--prominent,appearswheneverapatientis
ready;labelandbehaviordependonthepatient'schosenformat-- Video/Audio
triggersaVoIP-stylering,Chatopensthethreadwithasystem-levelpush(.5a)


SECTION: Today'searningssummary


SECTION:Upcomingscheduleditems(in-personbookingsacceptedvia.5b,plusany
follow-ups)


SECTION:Incomingin-personbookingrequests→ ACTION: "Accept"/"Decline"(see
.5b)


ACTION:"ManageChannel"


ACTION:"ViewPatients"(EHR accesslog)


DECISION: can_prescribeflagon? →show"IssuePrescription"actioninconsultation/
EHR view;ifoff,hiddenentirely


DECISION:can_request_labsflagon? →show"RequestLabTest"action;? open
question(§0) whetherthisextendsbeyondDoctortoanyalliedroles


COMPONENT:Bottomnav-- Dashboard,Queue,Channel,Earnings,Profile
19
SCREEN: Book 

In-Person Visit
COMPONENT:
Doctor's published availability calendar (date/time
slots they've opened up
INPUT: Reason for visit (brief)
Reason for visit (brief)
ACTION: Select a slot →

"Request Booking"
SCREEN (Doctor side):
Incoming Booking Request -- patient's stated reason,
requested slot
DECISION: Doctor accepts?
Yes → patient is now "ready"-- no action needed from
them yet, they simply wait for the incoming call/chat
prompt
No → patient notified,
Prompted to pick another slot or another doctor
Yes →
DATA: Payment captured in full
DATA: Payment captured in full
SCREEN: Visit
Confirmed
Date, time, location, calendar reminder
Physicalvisitshavenoqueueconcept -- the doctor needs
to actively confirm they can accommodate a specific date/
time before payment is collected,since a slot represents real
calendar capacity,not a virtual turn.
DATA NOTE:Booking Request
DATA: Booking request sent to doctor, status =
pending, no payment taken yet
DATA:Doctor Accepts
DATA: slot reserved on doctor's calendar, patient
prompted to pay
PROMPT: PATIENT
Patient prompted to pay
ACTION (Patient side):

"Confirm & Pay"
DATA: Payment Grace Period
DATA: If patient doesn't pay within a grace window
after doctor acceptance, the slot releases back to
availability
DATA NOTE:Cancellation/no-show
Cancellation/no-show: follows the same wallet-
refund principle as .17b -- interruption from either
side results in full wallet credit, no partial/forfeit
logic, keeping policy consistent across booking
types.
5b In-Person Visit -- Time Slots (Request → Accept → Pay → Confirm)
Doctor requests: Facility side:
...
ACTION: "Request Lab Test"(from consultation/EHR)

INPUT: Test type(s) -- searchable panel

INPUT: Notes/urgency

ACTION: "Send Request"

DATA: Lab request created, linked to patient EHR
SCREEN: Prescription
Inbox
SCREEN: Incoming Lab Bookings (Hospital/Clinic
dashboard)

ACTION: "Confirm Slot"

DATA: On completion, facility uploads results

ACTION: "Upload Results"→ INPUT: file/PDF, structured
values if applicable

DATA: Results pushed to patient EHR + notify requesting
doctor
Patient side:
SCREEN: Lab Requests
COMPONENT: Request Card -- test(s), requesting doctor,
status

ACTION: "Find Lab/Facility"→ list of hospitals/clinics
offering that test

ACTION: "Book Lab Slot"→ standard booking (date/time),
payment

SCREEN: Lab Booking Confirmation
10. Lab Requests
12.Doctor&AlliedHealth

Dashboard
(ServiceProvidersub-role)
S CREEN: Schedule--legacyviewretainedforanypre-booked/follow-up
appointmentsthatfalloutsidelivequeue(e.g.scheduledfollow-ups,planned
consults)

COMPONENT: Calendarview--bookedfollow-upsonly,notgeneralavailability
slots

DECISION: Booking type?

Livequeue(default/primary)→DoctorJourneyflow

Scheduledfollow-up(secondary,existsalongsidequeueforcontinuityofcare)
→traditionalcalendarslot
Schedule/Bookings(transitioningtoqueuemodel):
19+
Patientside:
ACTION: "Emergency"
SCREEN: Emergency
Directory
AECTION: One-tap call
Ambulance, National Emergency Line, nearest ER
SECTION:

Nearby emergency-capable

hospitals (distance, map)
...
COMPONENT:

"Share my location"
Sends live location to emergency contact + selected
facility
ACTION: "Alert Emergency Contact"
DATA: SMS/push
DATA: SMS/push to saved emergency contact with
location link
11. Emergency Directory
13.EntityAssociations

("Affiliations")
Covershowindividualpractitioners(Doctor&AlliedHealth,Nurse,NurseAid)linkto
organizationalEntities(Hospital,Clinic,Surgery,Pharmacy),howdual-hataccount
switchingworks,andhowEntitieslinktoeachother.AllassociationinvitesareEntity-
initiatedonly— apractitioneroranotherEntitycanneverrequesttojoin;theycanonly
acceptordecline.
13a.EntityInvitesaPractitioner
SCREEN:Team/Staff(insideFacilityDashboard§14)

ACTION: "InvitePractitioner"

INPUT: Searchbyname,email,phone,orplatformID

DECISION:Practitionerfoundonplatform?

Y es→continuebelow

No→INPUT: email/phonetosendanoff-platforminvitelink(theyregister,then
landinthependinginvite)

COMPONENT:Permissionlevelselector--"Staff"(listedasaffiliated,nocontrolover
Entityaccount)or"Admin"(canswitchintoandmanagetheEntity'sdashboard)

ACTION: "SendInvitation"

DATA: Createassociationrecord,status=pending,notifypractitioner
13b.PractitionerResponds
SCREEN:Invitations(notifications/profilearea)

COMPONENT:InvitationCard-- Entityname,logo,type(Hospital/Clinic/Pharmacy/
Surgery),permissionleveloffered

ACTION:"Accept"

ACTION:"Decline"

DECISION:Accepted?

No→ DATA: associationstatus = declined,notifyEntityadmin

Y es→ DATA: associationstatus = active →Entitynowappearsonpractitioner's
publicprofileasanaffiliationbadge(see13e)→ifpermission= Admin,unlock
account-switchtoggle(13c)
13c. 

Dual-HatAccountSwitching
(forpractitionersgrantedAdmin)
COMPONENT: Persistentaccount-contextswitcher(sameplaceasthePrimaryUser
↔ ServiceProvidertoggle)--nowshowsathirdoptionperactiveAdminaffiliation:
e.g."Dr.SarahMoyo"/"CityClinic(Admin)"

ACTION: "Switchto[EntityName] Admin"

DATA: SessioncontextswitchestoEntity'sdashboardpermissions--nonewaccount
orre-login,sameunderlyinguser,differentpermissionscope

ACTION: "SwitchbacktomyDraccount"→returnstopersonalProviderDashboard
(.12)

Use case this solves: adoctorwhoworksataclinictheydidn'tpersonallycreatecan
stillhelprunitsdashboardwithoutneedingseparatecredentials.
13d.

Entity↔ EntityAssociations
Sameinvite/acceptmechanicas13a/13b,butbetweentwoEntityaccounts(e.g.a
HospitalinvitingaPharmacytoassociateasitsin-housedispensary,oraClinicinviting
apartnerPharmacyforprescriptionreferrals).

COMPONENT:Associationtypeselector,setbytheinvitingEntity--?openquestion
fortheteam:

"Partner"--display/referralassociationonly(showsonbothpublicprofiles,powers
the"Dr/ClinicRecommended"prescriptiontaggingin13f),noaccountcontrol

"Managed"--invitingEntitygainsAdmin-levelcontrolovertheinvitedEntity's
dashboard(e.g.ahospitalgroupcentrallymanagingseveralclinic/pharmacy
accountsitowns)

Decidewhetherbothtypesshouldexistfromdayone,orship"Partner"onlyand
add"Managed"lateroncethere'sdemandformulti-entityownershipgroups.
19+
13a
13b
13c
13d
Doctor/Providerside:
ACTION: "Emergency"
SCREEN: Emergency
Directory (Provider view)
SECTION:

Incoming emergency alerts
Incoming emergency alerts routed to nearby/on-call
providers
SECTION:

Nearby emergency-capable

hospitals (distance, map)
...
COMPONENT:

"Share my location"
Sends live location to emergency contact + selected
facility
ACTION: Accept Emergency Case
DATA: EMG FLAG
DATA: Emergency case flagged in system, priority
routing overrides standard queue logic
11. Emergency Directory - Dr side
13e.

AffiliationDisplay
Profiletreatment
COMPONENT:Onapractitioner'spublicprofile--smallEntitylogo/badgerow:
"AffiliatedwithCityClinic,SunshinePharmacy"(tappable,routestothatEntity'spublic
profile/channel),samevisuallanguageasverified-organizationbadgesonX.


COMPONENT:OnanEntity'spublicprofile--"OurTeam"sectionlistingaffiliated
practitioners(StaffandAdminbothshown,permissionlevelnotpubliclyexposed).

Apractitionercanholdmultipleactiveaffiliationssimultaneously(e.g.worksattwo
clinics)--eachshownasaseparatebadge.
13f.

PrescriptionRouting

Enhancement(tiesinto.9)
Updateto.9"Choosepharmacy"step:DECISION-- doestheprescribingDr/Allied
HealthproviderhaveanyactivePharmacyaffiliations?

Y es→thosepharmaciesarepinnedatthetopofthelistwitha"DrRecommended"
tag

No→standardlist(nearby/rated),unaffected

Patientcanstillchooseanypharmacyregardlessofthetag--thisisasort/highlight,
neverarestriction.
13fe
13f
14.Hospital/ClinicDashboard
(cross-provider,PrimaryUserside)
SCREEN:FacilityDashboard(Home)


SECTION:Services/Departmentslist


ACTION:"AddService"→INPUT:servicename,description,price,duration/
capacity,department


SECTION:Bookingscalendar(surgeries,clinicappointments,labslots,bed
availabilityifhospital)


ACTION:"ManageStaff"→link/invitedoctors,nursestothisfacility'sroster
(see.13afortheinvitemechanic)


ACTION:"ManageAffiliations"→invite/manageEntity-to-Entityassociations
(see.13d)


ACTION:"ManageChannel"


SECTION:Incomingbookingsqueue→ACTION:"Confirm"/"Reschedule"/
"Decline"


DATA:Onbookingconfirmation,paymentcaptured,confirmationsentto
patient
14
13g.

Clinics/HospitalsReceiving

PrescriptionsDirectly
DECISION:DoestheClinic/Hospitalhavehas_pharmacy_dept=true?

Y es→FacilityDashboard(§14) gainsaPrescriptionInboxsectionidenticaltothe
Pharmacy's(§15),andthefacilityappearsasaselectableoptioninpatients'
"Choosepharmacy"step,taggedwithitsownname(not"DrRecommended"
unlessalsoaffiliated)

No→nochange,prescriptionscan'troutethere


?? openquestionfortheteam:shouldhas_pharmacy_deptrequireitsownpharmacy-
specificlicenseverification(like.2d)eventhoughit'sadepartmentofanalready-
verifiedClinic/Hospital? Compliance-driven--flagforreviewratherthanassuming
eitherway.
13g
15.PharmacyDashboard
SCREEN:PharmacyDashboard(Home)


SECTION:PrescriptionInbox(see§8)


SECTION:ProductCatalog(OTC items,sellabledirectly,notjustprescription-linked)


ACTION:"AddProduct"→INPUT: name,price,stock,category,image


SECTION:Orders(prescription-fulfillment+ directproductorders)


ACTION:"UpdateOrderStatus"→preparing/ready/dispatched/delivered


ACTION:"ManageChannel"


DATA:Inventorydecrementedonorderconfirmation
15
16.Marketplace
(cross-provider,PrimaryUserside)
ACTION: "Marketplace"(fromHome)


SCREEN: Marketplace


SECTION: Categories-- DoctorServices,Hospital/ClinicServices,Pharmacy
Products,NurseServices


COMPONENT: Product/ServiceCard--provider,price,rating,"book"or"buy"CTA
dependingontype


ACTION:Tapcard→Product/ServiceDetail


DECISION:Type?

Bookableservice(consult,surgeryslot,labtest,homevisit)→standardbooking
flow,paymentonconfirm

Physical/purchasableproduct(pharmacyOTC item)→COMPONENT: Cart→
ACTION: "Checkout"→payment→delivery/pickupchoice


DATA:Alltransactionsloggedcentrallyregardlessofprovidertype,forunifiedorder
history
16
Customer

GoalsandThemesMatrix
GoalorTheme1 GoalorTheme2
Two distinct booking
types live under "Book a
Doctor," chosen by the
patient or implied by the h
offered format: Live
Queue for virtual consults,
In-Person for physical
visits.
Tatenda Delan
Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman
GoalorTheme3 GoalorTheme4
Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman Billy Sweetman
Customer Goals and Themes Matrix
CustomerJourneyMap
Components Example
Customer Goals Goal
Stages StageName
Activities Activity Name
Features & Data Data or Feature
Opportunities Opportunity Name
Emotions Emotion /Feeling
Customer Goals
Stages
Activities
Features & Data
Opportunities
Emotions
SetupProfilesoIcanfindapickupgametoplayin.
Filloutmatchingdata Setupprofile
Enter personal details Set availablity Select favorite sports
F irst and Last Name

Age

Location
Select 3from list Days of the week
Opportunity Name
Customer Journey Map