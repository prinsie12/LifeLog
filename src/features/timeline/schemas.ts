import { z } from 'zod';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
] as const;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MiB
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MiB

export const timelineEntryTypeSchema = z.enum([
  'memory',
  'activity',
  'event',
  'goal',
  'reflection',
  'milestone',
]);

export const timelineEntryStatusSchema = z.enum([
  'planned',
  'in_progress',
  'completed',
  'skipped',
  'archived',
]);

export const captureEntrySchema = z.object({
  type: timelineEntryTypeSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Give this entry a short title.')
    .max(240, 'Title must be 240 characters or fewer.'),
  content: z.string().trim().max(10_000, 'Description is too long.').default(''),
  status: timelineEntryStatusSchema.default('planned'),
  startAt: z.string().min(1, 'Start date is required.'),
  endAt: z.string().nullable().optional(),
  isAllDay: z.boolean().default(false),
  isDraft: z.boolean().default(false),
  collection: z.string().trim().max(80).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
});

export type CaptureEntryInput = z.infer<typeof captureEntrySchema>;

export const createReminderSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Reminder title is required.')
    .max(240, 'Title must be 240 characters or fewer.'),
  description: z.string().trim().max(2000).default(''),
  scheduledAt: z.string().min(1, 'Reminder date and time is required.'),
  recurrence: z.enum(['none', 'daily', 'weekly', 'monthly', 'custom']).default('none'),
  customIntervalDays: z.number().int().min(1).max(365).optional(),
  entryId: z.string().nullable().optional(),
});

export type CreateReminderInput = z.infer<typeof createReminderSchema>;

export const dailyReflectionSchema = z.object({
  highlight: z.string().trim().min(1, 'Capture at least one highlight or thought from today.'),
  gratitude: z.string().trim().max(2000).default(''),
  tomorrowFocus: z.string().trim().max(2000).default(''),
  moodScore: z.number().int().min(1).max(5).nullable().optional(),
});

export type DailyReflectionInput = z.infer<typeof dailyReflectionSchema>;

export function validateAttachmentFile(
  file: { name: string; type: string; size: number },
  expectedKind: 'image' | 'audio'
): { valid: true } | { valid: false; error: string } {
  const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? '';
  if (expectedKind === 'image') {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(mime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
      return { valid: false, error: 'Unsupported image format. Use JPEG, PNG, WebP, or GIF.' };
    }
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return { valid: false, error: 'Image must be smaller than 10 MB.' };
    }
    return { valid: true };
  }

  if (!ALLOWED_AUDIO_MIME_TYPES.includes(mime as (typeof ALLOWED_AUDIO_MIME_TYPES)[number])) {
    return { valid: false, error: 'Unsupported audio format. Use WebM, MP4, MP3, OGG, or WAV.' };
  }
  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return { valid: false, error: 'Audio recording must be smaller than 20 MB.' };
  }
  return { valid: true };
}
