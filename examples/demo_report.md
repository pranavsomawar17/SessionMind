# Demo Report — Website Relaunch Weekly Sync

> This sample report was generated from [`tests/data/sample_meeting.json`](../tests/data/sample_meeting.json) using SessionMind's extraction and report renderer.
>
> **Download / open exported formats:** [`demo_report.html`](./demo_report.html) · [`demo_report.docx`](./demo_report.docx)

**Project:** Relaunch · **Started:** `2026-03-05 10:00 UTC` · **Ended:** `2026-03-05 10:05 UTC`

## Sources
- Sample transcript: tests/data/sample_meeting.json (27 transcript lines)
- Slides: relaunch_sync_deck.pptx (2 slides)
- Pipeline: SessionMind extraction & report renderer (app/services/extraction.py · app/report_render.py)

## Executive Summary
The team locked in March 15 as the website relaunch date pending checkout flow testing and provisionally selected CloudNine for hosting due to stronger uptime guarantees. Follow-ups were assigned for data residency verification, finance budget approval, privacy policy review, and updating the project plan, while blog migration ownership was deferred to next week.

## Meeting Overview
Weekly cross-functional sync covering launch readiness, hosting vendor selection between Acme and CloudNine, content migration scope, and outstanding legal/compliance checks.

## Participants
- Rahul
- Priya
- Meera
- Dan

## Key Discussion Points
- Development is approximately 80% complete, with checkout flow testing remaining before the March 15 target.
- Acme offers lower pricing, whereas CloudNine provides stronger uptime guarantees at a higher cost than originally estimated.
- Old forum content will be archived rather than migrated; blog migration ownership remains unassigned.
- Privacy policy review and India cookie consent requirements need confirmation from the legal team.

## Decisions (3)
- **Launch date is March 15** `[01:12]` — *"let's lock in March 15th"*
- **Pick CloudNine for hosting unless the data residency answer changes things** `[02:12]` — *"Let's pick CloudNine unless the residency answer changes things"*
- **Do not migrate the old forum; archive it** `[04:36]` — *"we decided not to migrate the old forum"*

## Action Items (7)
| Owner | Task | Deadline | Status | When |
|---|---|---|---|---|
| Rahul | Finish the checkout testing | next Wednesday | Assigned | `00:36` |
| Rahul | Write up the test report | Unknown | Assigned | `00:48` |
| Priya | Find out the data residency implications of Acme and email everyone | Friday | Assigned | `02:00` |
| Meera | Ask finance to approve the CloudNine quote | Monday | Assigned | `02:36` |
| Legal team | Legal team to review the new privacy policy | Unknown | Assigned | `03:36` |
| Unknown | Check with legal whether a cookie consent banner is needed for India | Unknown | Needs owner | `04:00` |
| Dan | Update the project plan with the new dates | tomorrow | Assigned | `04:12` |

## Open Questions (4)
| # | Question | Raised / Time | Status | Evidence |
|---|---|---|---|---|
| 1 | What are the data residency implications of choosing Acme? | `01:48` | Unanswered | what happens with our data residency requirements if we pick Acme |
| 2 | Is budget approval needed for CloudNine, which is above the original estimate? | `02:24` | Unanswered | What about budget approval |
| 3 | Who owns the blog content migration? | `03:00` | Deferred | Who owns the blog content right now |
| 4 | Is a cookie consent banner needed for customers in India? | `03:48` | Unanswered | do we need a cookie consent banner for customers in India |

## Risks / Blockers
- **Data residency compliance for Acme is still unverified** — *"I don't know yet. I'll find out and email everyone by Friday."*
- **CloudNine hosting exceeds the original budget estimate** — *"CloudNine is higher than the original estimate."*
- **Blog content migration has no assigned owner yet** — *"Not clear. Nobody has been assigned."*

## Mind Map
```text
Website Relaunch Weekly Sync
├── Launch Date
│   ├── Engineering ~80% complete; checkout QA remaining
│   ├── Decision: Lock in March 15 launch date
│   ├── Rahul: Finish checkout testing by next Wednesday
│   └── Dan: Update project plan by tomorrow
├── Hosting Vendor
│   ├── Acme cheaper vs CloudNine better uptime guarantees
│   ├── Decision: Pick CloudNine unless residency blocks
│   ├── Priya: Check Acme data residency by Friday
│   └── Meera: Request Finance approval for CloudNine Monday
├── Content Migration
│   ├── Decision: Archive old forum instead of migrating
│   └── Open question: Who owns blog content migration?
└── Legal & Compliance
    ├── Legal team to review new privacy policy
    └── Open question: Cookie banner needed in India?
```

## Important Moments
- **`01:12`** — March 15 launch date confirmed by the team (*"Yes, let's lock in March 15th."*) 
- **`02:12`** — CloudNine chosen provisionally as hosting vendor (*"Let's pick CloudNine unless the residency answer changes things."*) 
- **`04:48`** — Agreed to archive the old forum instead of migrating it (*"Also we decided not to migrate the old forum. It will be archived."*) 

## Changes From Previous Meeting
- Target launch date moved from tentative discussion to a locked-in March 15 commitment.
- Hosting shortlist narrowed to CloudNine pending finance approval and Acme residency check.
- Old forum migration officially dropped from scope in favor of archiving.

## Presentation Slides
### Slide 1: Launch Readiness & Hosting Options

Engineering completion: ~80% | Remaining: checkout flow QA
Hosting candidates: Acme (lower cost) vs CloudNine (higher uptime SLA)

*Speaker notes: Confirm target launch date and verify data residency requirements before signing hosting.*

### Slide 2: Content Migration & Compliance

Blog content ownership: TBD
Old community forum: archive instead of migrating
Privacy policy & India cookie consent review pending Legal

*Speaker notes: Assign project plan update and follow up with Legal.*

## Evidence Transcript
- **`[00:00]` Meeting Speaker**: Okay everyone, let's start. Today we need to cover the launch date, the hosting vendor and the content migration.
- **`[00:12]` Meeting Speaker**: First, the launch date. Marketing wants to go live on the 15th of March. Is that realistic?
- **`[00:24]` Meeting Speaker**: On the dev side we are about eighty percent done. The checkout flow still needs testing.
- **`[00:36]` Meeting Speaker**: Rahul, can you finish the checkout testing by next Wednesday?
- **`[00:48]` Meeting Speaker**: Yes, I'll do that. I'll also write up the test report.
- **`[01:00]` Meeting Speaker**: Okay good. So are we agreeing on March 15th as the launch date?
- **`[01:12]` Meeting Speaker**: Yes, let's lock in March 15th.
- **`[01:24]` Meeting Speaker**: Agreed. Next topic, the hosting vendor. Priya, you looked at the options?
- **`[01:36]` Meeting Speaker**: Yes. Acme is cheaper, but CloudNine has better uptime guarantees.
- **`[01:48]` Meeting Speaker**: Priya, what happens with our data residency requirements if we pick Acme?
- **`[02:00]` Meeting Speaker**: I don't know yet. I'll find out and email everyone by Friday.
- **`[02:12]` Meeting Speaker**: Okay. Let's pick CloudNine unless the residency answer changes things.
- **`[02:24]` Meeting Speaker**: Fine by me. What about budget approval? CloudNine is higher than the original estimate.
- **`[02:36]` Meeting Speaker**: Meera, could you ask finance to approve the CloudNine quote?
- **`[02:48]` Meeting Speaker**: Sure, I'll ask them on Monday.
- **`[03:00]` Meeting Speaker**: Third topic, content migration. Who owns the blog content right now?
- **`[03:12]` Meeting Speaker**: Not clear. Nobody has been assigned.
- **`[03:24]` Meeting Speaker**: Let's park that and discuss it next week.
- **`[03:36]` Meeting Speaker**: One more thing, the legal team still has to review the new privacy policy.
- **`[03:48]` Meeting Speaker**: Also, do we need a cookie consent banner for customers in India?
- **`[04:00]` Meeting Speaker**: Good question. Let's check with legal.
- **`[04:12]` Meeting Speaker**: Dan, please update the project plan with the new dates.
- **`[04:24]` Meeting Speaker**: Will do, by tomorrow.
- **`[04:36]` Meeting Speaker**: Also we decided not to migrate the old forum. It will be archived.
- **`[04:48]` Meeting Speaker**: Alright. Anything else? What time should we meet next week?
- **`[05:00]` Meeting Speaker**: Same time Thursday. Thanks everyone.
