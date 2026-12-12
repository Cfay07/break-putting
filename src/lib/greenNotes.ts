import { NAMED_NINES, ninesPart } from './builtInCourses';
import { shortCourse } from './roundSummary';

export interface NoteCourseRef {
  courseId?: string;
  course?: string;
  tee?: string;
  firstNine?: string;
  secondNine?: string;
  holeCount?: number;
}

/**
 * Canonical course slug so notes taken while scouting in NewRoundSheet match the exact same
 * course during a live round or on an imported round without a courseId.
 */
export function courseNoteSlug(courseId: string | undefined, courseName: string | undefined): string | null {
  const base = shortCourse(courseName) || (courseName ?? '').trim();
  if (base) {
    const slug = base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (slug) return slug;
  }
  if (courseId) return courseId.toLowerCase();
  return null;
}

/**
 * Resolves the green identifier for a hole ("Red 1" on named-nine courses like Ives Grove,
 * "1".."9" on 9-hole courses played twice, or "1".."18" on standard courses).
 */
export function holeNoteTarget(ref: NoteCourseRef, hole: number, nineOnly = false): string {
  const isNamed =
    (ref.courseId && NAMED_NINES.has(ref.courseId)) || /ives grove/i.test(ref.course ?? '');
  if (isNamed) {
    const [a, b] = ref.tee ? ninesPart(ref.tee).split('/') : [];
    const nine = hole <= 9 ? (ref.firstNine ?? a) : (ref.secondNine ?? b);
    if (nine?.trim()) return `${nine.trim()} ${((hole - 1) % 9) + 1}`;
  }
  const wrapNine = nineOnly || /vernon hills (muni|golf)/i.test(ref.course ?? '') || ref.courseId === 'builtin-vernon-hills';
  return String(wrapNine ? ((hole - 1) % 9) + 1 : hole);
}

export function greenNoteKey(
  courseId: string | undefined,
  courseName: string | undefined,
  target: string | number,
): string | null {
  const slug = courseNoteSlug(courseId, courseName);
  const t = String(target).trim();
  if (!slug || !t) return null;
  return `${slug}::${t}`;
}

export function greenNoteForHole(ref: NoteCourseRef, hole: number, nineOnly = false): string | null {
  return greenNoteKey(ref.courseId, ref.course, holeNoteTarget(ref, hole, nineOnly));
}
