# ODA component catalogue

The shared package is `@oda/ui`. Import its stylesheet once at the application root and scan its source in Tailwind. Components accept presentation data and callbacks. Network requests, permission checks and audit persistence belong to the consuming application.

## Foundations

| Export                                                                    | Use                                                                                                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Button                                                                    | Primary, secondary, ghost and destructive actions, with a minimum 44px target.                                                       |
| Input, Textarea, FormField                                                | Text entry with a visible label, hint or validation message. Pass the control as the field child.                                    |
| Select, Checkbox, RadioGroup, Switch, Tabs                                | Radix controls for selection and navigation. Supply accessible names and labels.                                                     |
| Dialog, Drawer, Popover, Tooltip, Toast                                   | Focus-managed overlays and transient feedback. Give dialogs a title and description. Mount the toast provider and viewport together. |
| Table, Badge, Avatar, Skeleton                                            | Shared display primitives. Prefer initials when a photograph is unavailable.                                                         |
| Money, MoneyBreakdown                                                     | Integer minor units in USD or ZWG, displayed with an explicit currency. Show pending, held and available balances separately.        |
| StatusBadge, StatusTimeline, defineStatuses                               | Configured labels, descriptions, icons and tones for any state machine. Supply the ordered steps and current status.                 |
| ProfileCard, VerifiedBadge, RecommendedTag                                | Provider summary and explicit verification or recommendation.                                                                        |
| PageHeader, DataView, EmptyState, ErrorState, OfflineBanner, LoadingState | Consistent page hierarchy and data states.                                                                                           |
| SensitiveField, ConfirmAction, ActionSummary                               | Mask personal data until the audit hook succeeds. Review consequential actions with their amount and consequence.                    |
| FileUpload                                                                | Validate type and size, display progress, and retry failed transfers. Supply an upload callback.                                     |
| QueueTracker, PaymentSheet, SlotPicker, ReviewQueueList                   | Reusable shells for queue position, payment review, available slots and review selection.                                            |
| AppShell, DashboardLayout, defineWidgets, WidgetFrame                     | Registry-driven navigation and dashboards. Supply the emergency access slot on every context.                                        |
| BalanceWidget, UpcomingWidget, TasksWidget, ActivityWidget                | Shared widget content for matching data shapes. Configure the widget order per context.                                              |
| ListDetail, ReviewQueue, ServiceRailQueue, DataTable                      | Responsive review surfaces and column-defined tables with filtering, sorting and pagination.                                         |

## Integration

Use semantic classes backed by the CSS variables in `packages/ui/src/styles.css`. The shared Tailwind configuration supplies the token names. Light is active by default. The dark token block is available for future testing and rollout.

Wrap the application with `UIStringsProvider` and localized messages. The web app maps next-intl messages into that provider. Storybook uses the English defaults for isolated specimens.

Run `pnpm --filter @oda/ui storybook` for the component catalogue. Run `pnpm design:check` after building the production web app to check contrast, bundle size, accessibility and visual snapshots. The visual check requires Docker and the pinned Playwright image. Update snapshots with `pnpm design:visual --update-snapshots` and review the images before committing.
