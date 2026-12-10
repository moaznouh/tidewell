export interface Mark { at: number; min: number; done: boolean }
const KEY = 'tidewell.tides.v1';

export const loadMarks = (): Mark[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};
export const addMark = (m: Mark) => {
  const all = loadMarks(); all.push(m);
  try { localStorage.setItem(KEY, JSON.stringify(all.slice(-60))); } catch { /* storage full or blocked */ }
  return all;
};
export const stats = (marks: Mark[]) => {
  const done = marks.filter((m) => m.done);
  const today = new Date().toDateString();
  const todays = done.filter((m) => new Date(m.at).toDateString() === today);
  return { total: done.length, todayCount: todays.length, todayMin: todays.reduce((a, m) => a + m.min, 0), allMin: done.reduce((a, m) => a + m.min, 0) };
};
