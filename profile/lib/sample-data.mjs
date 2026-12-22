import { mulberry32 } from "./utils.mjs";

/**
 * Deterministic sample dataset used ONLY when profile/data/github.json is missing.
 * Any card consuming this data displays a visible "Sample data" label.
 */
export function buildSampleGithubData(username = "octodev") {
  const rng = mulberry32(20260419);
  const today = new Date("2026-12-22T00:00:00Z");

  // Build 52 full weeks ending on today
  const totalDays = 52 * 7;
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - (totalDays - 1));

  // Align to Sunday
  const startDow = start.getUTCDay();
  start.setUTCDate(start.getUTCDate() - startDow);

  const days = [];
  let cursor = new Date(start);
  let idx = 0;

  while (cursor <= today) {
    const iso = cursor.toISOString().slice(0, 10);
    const r = rng();
    let count = 0;
    if (r > 0.28) {
      count = Math.floor(rng() * 14) + 1;
    }
    days.push({ date: iso, count, idx });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    idx++;
  }

  // Carve a clean 28-day longest streak in the middle of the year
  const streakStart = Math.max(20, Math.floor(days.length * 0.44));
  for (let i = streakStart; i < streakStart + 28 && i < days.length; i++) {
    days[i].count = Math.max(days[i].count, Math.floor(rng() * 11) + 4);
  }
  // Ensure clean breaks around the longest streak
  if (streakStart - 1 >= 0) days[streakStart - 1].count = 0;
  if (streakStart + 28 < days.length) days[streakStart + 28].count = 0;

  // Carve a clean 9-day current streak ending today
  for (let i = Math.max(0, days.length - 9); i < days.length; i++) {
    days[i].count = Math.max(days[i].count, Math.floor(rng() * 8) + 2);
  }
  if (days.length - 10 >= 0) days[days.length - 10].count = 0;

  const weeks = [];
  let totalContributions = 0;
  for (let i = 0; i < days.length; i += 7) {
    const slice = days.slice(i, i + 7).map((d) => {
      totalContributions += d.count;
      let contributionLevel = "NONE";
      if (d.count >= 12) contributionLevel = "FOURTH_QUARTILE";
      else if (d.count >= 8) contributionLevel = "THIRD_QUARTILE";
      else if (d.count >= 4) contributionLevel = "SECOND_QUARTILE";
      else if (d.count >= 1) contributionLevel = "FIRST_QUARTILE";
      return {
        date: d.date,
        contributionCount: d.count,
        contributionLevel
      };
    });
    weeks.push({ contributionDays: slice });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 1284,
      pullRequests: 96,
      issues: 48,
      stars: 412,
      repos: 34,
      followers: 185
    },
    languages: [
      { name: "TypeScript", size: 420000, color: "#3178C6" },
      { name: "JavaScript", size: 240000, color: "#F1E05A" },
      { name: "Rust", size: 150000, color: "#DEA584" },
      { name: "CSS", size: 95000, color: "#563D7C" },
      { name: "Python", size: 65000, color: "#3572A5" },
      { name: "Other", size: 30000, color: "#8B8B8B" }
    ],
    calendar: {
      totalContributions,
      weeks
    }
  };
}

/**
 * Computes total contributions, current streak, and longest streak (with dates)
 * from the GitHub contribution calendar.
 */
export function computeStreaks(calendar) {
  const flatDays = [];
  for (const w of calendar?.weeks ?? []) {
    for (const d of w.contributionDays ?? []) {
      flatDays.push({
        date: d.date,
        count: d.contributionCount ?? 0,
        level: d.contributionLevel ?? "NONE"
      });
    }
  }

  let longest = { length: 0, start: null, end: null, dates: new Set() };
  let curLen = 0;
  let curStart = null;
  let curDates = [];

  for (const d of flatDays) {
    if (d.count > 0) {
      if (curLen === 0) curStart = d.date;
      curLen++;
      curDates.push(d.date);
      if (curLen >= longest.length) {
        longest = {
          length: curLen,
          start: curStart,
          end: d.date,
          dates: new Set(curDates)
        };
      }
    } else {
      curLen = 0;
      curStart = null;
      curDates = [];
    }
  }

  // Current streak: walk backwards from the last day (allow today = 0 if yesterday > 0)
  let current = { length: 0, start: null, end: null };
  let endIdx = flatDays.length - 1;
  if (endIdx >= 0 && flatDays[endIdx].count === 0 && endIdx > 0 && flatDays[endIdx - 1].count > 0) {
    endIdx--;
  }
  if (endIdx >= 0 && flatDays[endIdx].count > 0) {
    let i = endIdx;
    while (i >= 0 && flatDays[i].count > 0) {
      i--;
    }
    const startIdx = i + 1;
    current = {
      length: endIdx - startIdx + 1,
      start: flatDays[startIdx].date,
      end: flatDays[endIdx].date
    };
  }

  const total =
    calendar?.totalContributions ??
    flatDays.reduce((acc, d) => acc + d.count, 0);

  return { total, current, longest, flatDays };
}
