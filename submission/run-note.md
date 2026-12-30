# Short run note — form field 8

Requires Node.js 26 (verified with 26.14.0 on Windows x64) and npm. Download/extract the repo and open PowerShell in its folder:

```powershell
npm.cmd ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run build
npm.cmd start
```

Open http://127.0.0.1:3000. For new Gemini assessments, put your own `GEMINI_API_KEY` in ignored `.env.local` and restart; the default model is `gemini-3.5-flash-lite`. No entrant API key is included. Without a key, try import, inspection, comparison/manual review and the retained evaluation at `/evaluation`; viewing that evidence makes no new API requests. On macOS/Linux use `npm` and copy the environment example only if no local file exists; those platforms are not verified here.

Choose **Load organizer sample**, browse **Move-in records**, then enter a room in **Move-out inspection**. Add licensed illustrative pairs through **Photo evidence**. In **Compare & review**, read the original evidence, request AI suggestions if configured, and explicitly accept/correct or record a justified follow-up. **Inspection report** exports standalone HTML after its readiness checks; browser printing produces PDF. The finished human-reviewed report should be at `submission/inspection-report.html` once exported; the preparation checklist records whether it has been added.

Codex extensively assisted implementation, debugging, testing and documentation; ChatGPT assisted planning/review; Gemini powers classifications. Ready-made components include Next.js/React, TypeScript, Tailwind, Zod, SheetJS, Google Gen AI SDK, Sharp and Lucide. Wikimedia illustrative photos: Almanta (CC BY-SA 4.0), Kotivalo and BrokenSphere (CC BY-SA 3.0). Full credits/links: `public/sample-photos/README.md`; component disclosures: `docs/THIRD_PARTY.md`. Photos are not actual historical inspection evidence. No payment/legal determinations or image-based defect detection.
