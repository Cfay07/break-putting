import { describe, expect, it } from 'vitest';
import { courseNoteSlug, greenNoteForHole, greenNoteKey, holeNoteTarget } from './greenNotes';

describe('greenNotes', () => {
  it('normalizes course names so scouting notes match live and imported rounds', () => {
    expect(courseNoteSlug('builtin-strawberry', 'The Club at Strawberry Creek')).toBe('strawberry-creek');
    expect(courseNoteSlug(undefined, 'Strawberry Creek (9)')).toBe('strawberry-creek');
    expect(greenNoteKey('builtin-strawberry', 'The Club at Strawberry Creek', 7)).toBe('strawberry-creek::7');
  });

  it('uses named nines on 27-hole courses like Ives Grove and wraps 9-hole munis', () => {
    expect(
      holeNoteTarget(
        { courseId: 'builtin-ives-grove', course: 'Ives Grove Golf Links', firstNine: 'Red', secondNine: 'White' },
        11,
      ),
    ).toBe('White 2');
    expect(holeNoteTarget({ courseId: 'builtin-vernon-hills', course: 'Vernon Hills Golf Course' }, 12)).toBe('3');
    expect(greenNoteForHole({ course: 'Brighton Dale Links' }, 14)).toBe('brighton-dale::14');
  });
});
