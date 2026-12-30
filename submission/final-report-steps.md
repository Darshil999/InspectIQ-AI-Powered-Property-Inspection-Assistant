# Generate the genuine submission report

The genuine workspace has 26 observations, six illustrative photographs and 19 genuine saved Gemini assessments. **The participant has now completed all 19 human reviews.** The app-generated final HTML is saved at `submission/inspection-report.html`, revision 59, and has been verified offline. The instructions below also explain regeneration if decisions change; the agent did not select or alter any category. Existing verification-only HTML/PDF under `tmp/` is test evidence, never the finished submission report.

## 1. Review all pending assessments

Open http://127.0.0.1:3000/?view=report and select **Review pending items** if any reviews are pending. The current export has 19/19 reviews complete. Read the original move-in and saved move-out observations, ratings, age context, AI explanation and supporting evidence for each item. Each explicit save advances the pending queue; navigation alone approves nothing.

Do not reimport the workbook, clear the genuine data directory or edit observations just to obtain a convenient label. Relevant evidence/photo edits deliberately invalidate the affected suggestion and decision. Reuse of a current saved assessment requires no new API call.

## 2. Accept or correct

- If a supported suggestion matches your judgment, select **Accept suggestion**.
- If you genuinely disagree, choose your final category, enter your evidence-based explanation and select **Save correction**. The original AI suggestion remains separately recorded.
- An uncertain/provisional result cannot be accepted as a supported suggestion. If you can justify a category, make a reasoned manual decision; otherwise retain follow-up.

The category is a condition description, not an assignment of blame or financial responsibility. Do not invent a disagreement just to make the video more dramatic. Identify one defensible human correction during your review for the mandatory demonstration; the script does not prescribe a category.

## 3. Record justified follow-ups

Choose the follow-up option, retain **no final category**, explain what is unknown/needs checking and save. The sink's unchanged rating/new-chip conflict needs substantive review or reasoned follow-up. Missing baseline item 22, missing move-out item 26 and improved item 12 receive no deterioration category. Unsafe ratings remain prominent; recording a follow-up does not resolve a safety issue.

## 4. Generate final HTML

After the last review, select **Open report workspace**. Confirm recorded coverage, current reviews and three readable photo pairs. Resolve any stale decisions or missing referenced files. Select **Generate final HTML**. A readiness failure must be fixed or explicitly recorded through the supported workflow; never substitute a test report.

Open the downloaded file and verify:

- It says final, with **no DRAFT or VERIFICATION ONLY banner**.
- All 26 items and seven original rooms are present.
- Your selected categories, correction reasons and unresolved follow-ups are accurate; original AI suggestions remain separate.
- Missing ratings, dishwasher improvement, sink conflict, unsafe ratings, six photos/three pairs and credits remain visible.
- Its report revision matches the latest decisions. Regenerate after any subsequent evidence or decision change.

Copy the actual downloaded file to **`submission/inspection-report.html`** using your file manager, retaining its embedded images. Do not copy `tmp/m5-verification-final.html` or any other automated fixture. The target now contains the genuine validated final HTML. Regenerate it if any relevant decision/evidence changes.

## 5. Export PDF if desired

Use **Print / Save as PDF** in the workspace, or print the independently opened final HTML. Select A4, enable background graphics and disable browser headers/footers so local file paths are omitted. Inspect every PDF page for clipping, missing images and readable text. An optional genuine PDF can be placed at `submission/inspection-report.pdf`; the HTML alone satisfies the approved webpage-report approach.

## 6. Verify independently

Close/stop the app after saving the file; open `submission/inspection-report.html` directly with the network offline. Check all six images, room navigation and your correction/follow-up. Printing should still work. Restart the app afterward if recording a live demonstration. No key or server is needed to read the exported file.

Before the deadline, manually review/commit/push the genuine report with the code, make the repo public and confirm the report opens from the repository download. The agent does not perform Git/publication/submission. Complete all changes before **noon ET December 30**; target submission by **11:30 a.m. ET**.
