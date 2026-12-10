const KEY = 'break.favCourses';

export function favoriteCourseIds(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function isFavoriteCourse(id: string): boolean {
  return favoriteCourseIds().includes(id);
}

export function toggleFavoriteCourse(id: string): string[] {
  const cur = favoriteCourseIds();
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur];
  try {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // ignore storage errors
  }
  return next;
}
