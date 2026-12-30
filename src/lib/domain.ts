import { z } from "zod";

export const ratingSchema = z.number().int().min(1).max(5).nullable();
export const labelSchema = z.enum(["normal_wear", "damage", "maintenance"]);
export const ratingNames: Record<number, string> = {
  5: "Excellent",
  4: "Good",
  3: "Fair",
  2: "Poor",
  1: "Unsafe",
};

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T12:00:00Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }, "Use a real calendar date.");

export const photoSchema = z.object({
  id: z.string().uuid(),
  itemId: z.number().int().positive(),
  phase: z.enum(["move_in", "move_out"]),
  filename: z.string().min(1).max(150),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  illustrative: z.boolean(),
  sourceUrl: z
    .string()
    .url()
    .regex(/^https?:\/\//)
    .nullable(),
  attribution: z.string().max(1000),
  permission: z.string().min(1).max(1000),
  licenseName: z.string().max(200).default("Uploader-provided permission"),
  licenseUrl: z
    .string()
    .url()
    .regex(/^https?:\/\//)
    .nullable()
    .default(null),
  caption: z.string().max(500).default(""),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  byteSize: z.number().int().positive().optional(),
  addedAt: z.string().datetime().optional(),
  sampleAssetId: z.string().max(100).nullable().default(null),
});

export const baselineItemSchema = z.object({
  id: z.number().int().positive(),
  room: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  ageAtMoveIn: z.string().max(200),
  rating: ratingSchema,
  note: z.string().max(4000),
  source: z.object({ sheet: z.literal("Move-in"), row: z.number().int().min(2) }),
});

export const observationSchema = z
  .object({
    itemId: z.number().int().positive(),
    rating: ratingSchema,
    note: z.string().max(4000),
    state: z.enum(["inspected", "not_checked"]),
    revision: z.number().int().positive(),
    savedAt: z.string().datetime(),
  })
  .refine((value) => value.state !== "inspected" || value.rating !== null, {
    message: "An inspected item needs a rating. Choose not checked if it could not be inspected.",
  })
  .refine(
    (value) =>
      value.state !== "not_checked" || (value.rating === null && value.note.trim().length > 0),
    {
      message: "A not-checked item needs a reason and no rating.",
    },
  );

export const suggestionSchema = z.object({
  itemId: z.number().int().positive(),
  evidenceRevision: z.number().int().positive(),
  status: z.enum(["suggested", "needs_review", "insufficient_evidence"]),
  label: labelSchema.nullable(),
  explanation: z.string().min(1).max(2000),
  evidence: z.array(
    z.object({
      field: z.enum(["ageAtMoveIn", "moveInNote", "moveOutNote", "ratings", "dates"]),
      quote: z.string().min(1),
    }),
  ),
  model: z.string(),
  runId: z.string(),
  createdAt: z.string().datetime(),
  promptVersion: z.string().default("legacy"),
  evidenceHash: z.string().default(""),
  uncertainty: z.string().max(1000).default(""),
});

export const decisionSchema = z.object({
  itemId: z.number().int().positive(),
  evidenceRevision: z.number().int().positive(),
  label: labelSchema.nullable(),
  outcome: z.enum(["accepted", "corrected", "follow_up", "manual"]),
  reason: z.string().max(2000),
  decidedAt: z.string().datetime(),
  originalSuggestion: suggestionSchema.nullable().default(null),
});

export const assessmentFailureSchema = z.object({
  itemId: z.number().int().positive(),
  evidenceRevision: z.number().int().nonnegative(),
  code: z.string().max(100),
  message: z.string().max(1000),
  attemptedAt: z.string().datetime(),
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});

export const importNoticeSchema = z.object({
  code: z.string(),
  message: z.string(),
  itemId: z.number().optional(),
});

export const inspectionSchema = z
  .object({
    schemaVersion: z.literal(1),
    verificationOnly: z.boolean().default(false),
    id: z.string().uuid(),
    revision: z.number().int().positive(),
    property: z.object({
      name: z.string().min(1),
      unit: z.string().min(1),
      fictional: z.literal(true),
    }),
    moveInDate: calendarDateSchema,
    moveOutDate: calendarDateSchema,
    importedAt: z.string().datetime(),
    sourceFilename: z.string().min(1),
    baseline: z.array(baselineItemSchema).min(1).max(500),
    notices: z.array(importNoticeSchema),
    observations: z.array(observationSchema),
    photos: z.array(photoSchema),
    suggestions: z.array(suggestionSchema),
    decisions: z.array(decisionSchema),
    assessmentFailures: z.array(assessmentFailureSchema).default([]),
    evidenceRevisions: z
      .record(z.string().regex(/^\d+$/), z.number().int().nonnegative())
      .default({}),
  })
  .superRefine((value, context) => {
    if (value.moveOutDate < value.moveInDate)
      context.addIssue({ code: "custom", message: "Move-out must not precede move-in." });
    const ids = value.baseline.map((item) => item.id);
    if (new Set(ids).size !== ids.length)
      context.addIssue({ code: "custom", message: "Baseline item IDs must be unique." });
    for (const name of [
      "observations",
      "suggestions",
      "decisions",
      "assessmentFailures",
    ] as const) {
      const entries = value[name];
      if (new Set(entries.map((entry) => entry.itemId)).size !== entries.length)
        context.addIssue({ code: "custom", message: `Duplicate item in ${name}.` });
      if (entries.some((entry) => !ids.includes(entry.itemId)))
        context.addIssue({ code: "custom", message: `Unknown item in ${name}.` });
    }
    if (value.photos.some((photo) => !ids.includes(photo.itemId)))
      context.addIssue({ code: "custom", message: "Unknown photo item." });
    if (new Set(value.photos.map((photo) => photo.id)).size !== value.photos.length)
      context.addIssue({ code: "custom", message: "Photo IDs must be unique." });
    for (const itemId of ids)
      for (const phase of ["move_in", "move_out"] as const) {
        if (
          value.photos.filter((photo) => photo.itemId === itemId && photo.phase === phase).length >
          3
        )
          context.addIssue({
            code: "custom",
            message: "Use at most three photos per item and inspection date.",
          });
      }
  });

export type Inspection = z.infer<typeof inspectionSchema>;
export type BaselineItem = z.infer<typeof baselineItemSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type ImportNotice = z.infer<typeof importNoticeSchema>;
export type Photo = z.infer<typeof photoSchema>;
export type Suggestion = z.infer<typeof suggestionSchema>;
export type Decision = z.infer<typeof decisionSchema>;

export function groupByRoom(items: BaselineItem[]) {
  const rooms = new Map<string, BaselineItem[]>();
  for (const item of items) rooms.set(item.room, [...(rooms.get(item.room) ?? []), item]);
  return Array.from(rooms, ([name, roomItems]) => ({ name, items: roomItems }));
}

export function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Toronto",
  }).format(new Date(value));
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00Z`));
}
