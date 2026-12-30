# Tools, components, and data

Application AI provider: Google Gemini through the official `@google/genai` SDK. Model is configurable; current default candidate is `gemini-3.5-flash-lite`. Actual access and evaluation outcomes are recorded separately in VERIFICATION.md. Google API usage terms apply. No AI inspection outputs are hardcoded.

M3 production assessments are genuine Gemini responses. Two recorded real outputs are included under `tests/fixtures/` solely for offline cache/review regression tests, explicitly identified as fixtures and never loaded by the production classifier. Test-only failure/concurrency outputs are not model-quality evidence. The live guard test is opt-in and consumes actual API quota. M5's separate formal evaluation uses fresh real Gemini calls on developer-defined synthetic cases; see [EVALUATION.md](EVALUATION.md) for retained results and semantic limitations.

Development tools: Codex was used extensively for implementation, debugging, testing and documentation. ChatGPT assisted with planning and review. The participant defined/approved product decisions and scope, reviews functionality, makes genuine final inspection decisions and handles Git, recording and submission; this does not claim manual coding by the participant. The initial OpenAI connectivity attempt returned a rate/quota limit; the user then switched the runtime provider to Gemini. OpenAI is not an application dependency or classification provider.

| Component                                              | Purpose                                                               | License recorded from distributed package |
| ------------------------------------------------------ | --------------------------------------------------------------------- | ----------------------------------------- |
| Next.js, React, React DOM                              | Application framework and UI                                          | MIT                                       |
| TypeScript                                             | Static type checking                                                  | Apache-2.0                                |
| Tailwind CSS and its PostCSS integration               | Styling                                                               | MIT                                       |
| Zod                                                    | Domain and AI response validation                                     | MIT                                       |
| SheetJS Community Edition 0.20.3                       | XLSX import                                                           | Apache-2.0                                |
| Google Gen AI SDK                                      | Gemini API client                                                     | Apache-2.0                                |
| Lucide React                                           | Interface icons                                                       | ISC                                       |
| clsx                                                   | Conditional CSS class names                                           | MIT                                       |
| Vitest                                                 | Unit and integration tests                                            | MIT                                       |
| Playwright                                             | Browser tests                                                         | Apache-2.0                                |
| ESLint and Next ESLint configuration                   | Linting                                                               | MIT                                       |
| Prettier                                               | Source formatting                                                     | MIT                                       |
| Sharp                                                  | Decode, orient, resize and reencode uploaded photos; strip metadata   | Apache-2.0                                |
| axe-core 4.14.1 (existing transitive development tool) | Automated accessibility checks in Chromium; no runtime app dependency | MPL-2.0                                   |

The lockfile records exact installed versions and integrity metadata. Dependency license files remain in their distributions; no application-wide open-source license is granted. Third-party rights remain with their owners. Additional transitive components are listed by npm in the dependency tree; final release verification will check any additional notice obligations introduced by later milestones.

Data: the unchanged organizer-provided fictional inspection workbook, included only as the necessary hackathon reproduction input. See public/samples/README.md. Other original organizer references stay local except where already tracked in the starting checkout, which the user must review manually.

Sharp's distributed native packages include libvips and other image libraries with their own license/notice files. The installed Windows `@img/sharp-win32-x64` package declares `Apache-2.0 AND LGPL-3.0-or-later`; its README lists the bundled libraries and their licenses, including LGPLv3 components. Their distributed notices remain with the installed packages. No native binaries are copied into this repository; npm installs the locked distributions. See the installed `sharp` and platform-specific `@img` packages for their licenses and third-party notices.

Images: six public photographs acquired from Wikimedia Commons for M2. Almanta's two door-hardware photos use CC BY-SA 4.0; Kotivalo's closed/open kitchen-cabinet views and BrokenSphere's closed/open Asko dishwasher views use CC BY-SA 3.0. Attribution, original source links, photo license links, changes and limitations are recorded in [the photo-source record](../public/sample-photos/README.md) and machine-readable [manifest](../public/sample-photos/manifest.json). Those licenses apply to the photographs; they do not license the application. Keep attribution, applicable licenses and change notices with redistributed/adapted photos, including report exports in M4.

The photographs are illustrative stock views, not historical pictures of the fictional apartment. They do not independently substantiate its defects or appliance replacement. No AI image generation or scene/condition edits were performed. Each included image was visually inspected for people/identifying details; metadata was removed during processing. Additional uploads require a user ownership/reuse and non-identification attestation; the app does not automatically verify rights or detect identifying content.

The application logo is an original simple house/check drawing; UI icons come from Lucide. System fonts are used without a remote font service.
