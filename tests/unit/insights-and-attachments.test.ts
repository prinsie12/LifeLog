import { describe, expect, it } from 'vitest';
import { computeLifeInsights } from '@/features/insights/analytics';
import { validateAttachmentFile } from '@/features/timeline/schemas';
import type { TimelineEntryItem } from '@/types/domain';

function entry(overrides: Partial<TimelineEntryItem>): TimelineEntryItem {
  return {
    id: 'e-1',
    type: 'memory',
    title: 'Entry',
    content: '',
    status: 'completed',
    startAt: '2026-12-27T10:00:00.000Z',
    endAt: null,
    timezone: 'UTC',
    isAllDay: false,
    isDraft: false,
    hiddenFromOnThisDay: false,
    collection: null,
    tags: [],
    attachments: [],
    archivedAt: null,
    createdAt: '2026-12-27T10:00:00.000Z',
    updatedAt: '2026-12-27T10:00:00.000Z',
    ...overrides,
  };
}

describe('Life Insights analytics & media attachment validation', () => {
  it('computes honest zero/null statistics for an empty workspace', () => {
    const result = computeLifeInsights([], 'week', new Date('2026-12-27T12:00:00.000Z'), 'UTC');
    expect(result.totalEntries).toBe(0);
    expect(result.activityCompletionRate).toBeNull();
    expect(result.dailyCadence).toHaveLength(7);
    expect(result.citedEntries).toEqual([]);
  });

  it('computes real completion rate, counts, and cited entries excluding drafts and archived items', () => {
    const now = new Date('2026-12-27T12:00:00.000Z');
    const items: TimelineEntryItem[] = [
      entry({ id: 'a1', type: 'activity', status: 'completed', startAt: '2026-12-27T08:00:00.000Z' }),
      entry({ id: 'a2', type: 'activity', status: 'planned', startAt: '2026-12-26T09:00:00.000Z' }),
      entry({ id: 'm1', type: 'memory', startAt: '2026-12-25T18:00:00.000Z' }),
      entry({ id: 'draft', type: 'memory', isDraft: true, startAt: '2026-12-27T09:00:00.000Z' }),
      entry({
        id: 'archived',
        type: 'activity',
        status: 'completed',
        archivedAt: '2026-12-27T10:00:00.000Z',
      }),
      entry({ id: 'old', type: 'milestone', startAt: '2026-10-01T10:00:00.000Z' }),
    ];

    const week = computeLifeInsights(items, 'week', now, 'UTC');
    expect(week.totalEntries).toBe(3);
    expect(week.activitiesTotal).toBe(2);
    expect(week.activitiesCompleted).toBe(1);
    expect(week.activityCompletionRate).toBe(50);
    expect(week.memoriesCaptured).toBe(1);

    const all = computeLifeInsights(items, 'all', now, 'UTC');
    expect(all.totalEntries).toBe(4);
    expect(all.milestonesCount).toBe(1);
  });

  it('validates image and audio upload MIME types and file size ceilings', () => {
    expect(
      validateAttachmentFile({ name: 'photo.jpg', type: 'image/jpeg', size: 1024 * 500 }, 'image')
    ).toEqual({ valid: true });

    expect(
      validateAttachmentFile({ name: 'script.svg', type: 'image/svg+xml', size: 500 }, 'image')
        .valid
    ).toBe(false);

    expect(
      validateAttachmentFile(
        { name: 'huge.png', type: 'image/png', size: 15 * 1024 * 1024 },
        'image'
      ).valid
    ).toBe(false);

    expect(
      validateAttachmentFile(
        { name: 'note.webm', type: 'audio/webm;codecs=opus', size: 256_000 },
        'audio'
      )
    ).toEqual({ valid: true });

    expect(
      validateAttachmentFile({ name: 'exe.bin', type: 'application/octet-stream', size: 500 }, 'audio')
        .valid
    ).toBe(false);
  });
});
