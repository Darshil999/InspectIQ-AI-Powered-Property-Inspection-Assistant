# InspectIQ demonstration — target 2:45

This plan covers the brief's **four mandatory video steps**, then difficult-case/evaluation evidence. The video itself is a participant deliverable and has not been recorded. Do not claim it exists or that a finished genuine report has been supplied until those actions are complete.

## Prepare two honest workspaces

1. Keep the genuine inspection at **http://127.0.0.1:3000**. Do not reimport or reset it. Review the genuine assessments yourself using [final-report-steps.md](final-report-steps.md). Identify a category you genuinely want to correct, with a defensible reason; the script does not invent a wrong AI response or prescribe a label.
2. For the clean loading/phone walkthrough, use a separate local process on **port 3500**, with `INSPECTIQ_DATA_DIR=tmp/demo-walkthrough`. This directory starts empty and never replaces the genuine workspace. The agent prepares it locally; if it has ended, open a separate PowerShell terminal in the repo and run:

```powershell
$env:INSPECTIQ_DATA_DIR='tmp/demo-walkthrough'
npm.cmd run start -- --port 3500
```

After stopping that separate terminal, remove its override with `Remove-Item Env:INSPECTIQ_DATA_DIR` before using that terminal for the genuine app. One server per data directory. This is a local demonstration process, not a deployment.

3. For a continuous final-report flow, complete the other genuine reviews before recording and leave your chosen correction for the recording. If all reviews are already complete, use **Edit decision** only for a genuine reconsideration you endorse; regenerate the report after any change. Never manufacture an error to satisfy the demo.
4. Fill the bracketed category/reason in the narration with your actual judgment. Keep that sentence short. Have the source notes below ready to enter. Set browser/device emulation to **390 × 844** for the phone section, then restore desktop width for comparison/report.
5. The main script intentionally shows **saved genuine Gemini assessments**, explicitly disclosed. It does not misrepresent cached output as newly generated. The separate formal evaluation contains fresh API evidence; opening it does not call Gemini.

## Timed screen actions and exact narration

| Time          | Screen action                                                                                                                                                                                                         | Narration                                                                                                                                                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0:00–0:12** | Start at the empty walkthrough workspace on 3500. Show the app title and import control; camera off.                                                                                                                  | “InspectIQ helps a property manager compare move-in and move-out conditions, with a person making the final decision. This example is fictional.”                                                                                                                         |
| **0:12–0:28** | Click **Load organizer sample** (one of the visible import buttons), then **Move-in records**. Click **Entrance** and show its three original items.                                                                  | “I load the supplied Excel record. All twenty-six items stay grouped in their original seven rooms, with their ratings, notes and age context preserved.”                                                                                                                 |
| **0:28–1:02** | Switch to 390 px. Open **Move-out inspection**, Entrance/item 1. Use **Use illustrative pair** before entering a rating, then rate/save all three Entrance items using the table below. Briefly show the saved photo. | “On a phone-sized screen, I record this entire room. I add a permitted illustrative photo pair, select each observed condition and save the notes. The original baseline stays unchanged, and every saved item updates inspection progress.”                              |
| **1:02–1:12** | Switch to desktop and the genuine completed-observation workspace on 3000, **Compare & review**.                                                                                                                      | “I’m switching to the completed fictional inspection. Other rooms were entered beforehand. These are saved genuine Gemini assessments, not new calls.”                                                                                                                    |
| **1:12–1:38** | Show before/after evidence on the chosen review item, its AI label and **Supporting evidence**. Choose your actual different category, enter your concise reason, **Save correction**.                                | “The ratings identify the change; Gemini interprets the written evidence. I can inspect its sources. Here, I choose [your category] because [your actual evidence-based reason]. Saving my correction keeps the original AI suggestion separately.”                       |
| **1:38–1:54** | Show Bedroom walls/item 22 via the room/condition filter, or sink/item 16 if already reasonedly reviewed. Prefer item 22 for speed.                                                                                   | “This item has no move-in rating, so the app cannot compare it and never guesses one. Conflicting notes and ratings also stay visible for human judgment.”                                                                                                                |
| **1:54–2:24** | Open **Inspection report**, confirm readiness, **Generate final HTML**. Open the standalone preview; use its Entrance room link to show both photos. Show a correction or follow-up if time permits.                  | “The final report uses my recorded decisions, includes all twenty-six items and embeds the photo pairs. Missing evidence and follow-ups remain explicit. The HTML opens independently, and browser printing saves a PDF.”                                                 |
| **2:24–2:45** | Open `/evaluation`. Show 9/9 clear labels, 12/13 semantic review and the fan limitation. End at 2:45.                                                                                                                 | “Fifteen synthetic cases included thirteen fresh Gemini assessments. Nine clear labels matched developer references, but one fan explanation asserted unverified wear. This is not production accuracy. Human review remains essential, and the photos are illustrative.” |

Speak naturally; allow clicks/loads to finish. Aim for 2:45 and keep every mandatory step before 3:00. If rehearsal runs long, shorten narration/evaluation detail, never omit one of the four required steps or imply a failed operation succeeded.

### Exact organizer values for the phone room

| Entrance item    | Move-out rating | Move-out note                             | Action                                                                 |
| ---------------- | --------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| 1, Door and lock | **5**           | Leave blank, as supplied.                 | Use the illustrative pair before entering the rating; **Save & next**. |
| 2, Walls         | **4**           | `A few small scuffs near the hooks`       | **Save & next**.                                                       |
| 3, Smoke alarm   | **1**           | `Alarm is gone, only the bracket is left` | **Save**; show three recorded Entrance items.                          |

These are supplied fictional observations, not newly invented inspection evidence. The pair illustrates the photo workflow, not the alarm's condition. Keep its illustrative disclosure visible when showing it.

## Temporary Gemini/API fallback

The timed plan already discloses saved genuine assessments and requires no new classification request. If you additionally attempt a fresh request and it fails, show the real error briefly and say: “The provider is temporarily unavailable. I’m showing a previously generated genuine assessment, clearly marked as saved; this is not a new response.” Reload saved data if needed and continue the supported review/report workflow. Do not use offline test fixtures or verification decisions as real results.

If an item has no valid saved assessment, use a reasoned manual decision/follow-up and label it honestly, or demonstrate a different item with a valid saved assessment. Do not claim a failed call succeeded. The retained formal evaluation may still be shown as historical measured evidence, with its date and limitation.

## After recording

Verify duration and all four steps, copy the genuine latest exported HTML to `submission/inspection-report.html`, and check it independently. If any decision changed after export, regenerate it. Upload under a neutral account name, test the video without sign-in, manually review/commit/push all final files and submit before the deadline. See [recording-checklist.md](recording-checklist.md) and [README.md](README.md).
