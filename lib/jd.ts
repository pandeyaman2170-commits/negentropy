const SIGNAL = /\b(responsibilit\w*|requirements?|required|qualifications?|preferred|skills?|experience|years?|role|you will|you'll|we are looking|we're looking|the person|degree|bachelor\w*|master\w*|proficien\w*|knowledge of|familiar\w*|develop\w*|design\w*|build\w*|manag\w*|analy\w*|collaborat\w*|education|job description|about the (job|role))\b/gi;

// Returns the stretch of a pasted careers page (at most `max` characters) that looks most like the job description.
export function focusJobDescription(text: string, max: number): string {
  if (text.length <= max) return text;
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .flatMap(l => l.match(/[\s\S]{1,600}/g) ?? []);
  const score = lines.map(l => (l.match(SIGNAL)?.length ?? 0) * (l.length < 30 ? 0.5 : 1));
  let best = 0, bestStart = 0, bestEnd = 0, start = 0, size = 0, total = 0;
  for (let end = 0; end < lines.length; end++) {
    size += lines[end].length + 1; total += score[end];
    while (size > max && start <= end) { size -= lines[start].length + 1; total -= score[start]; start++; }
    if (total > best) { best = total; bestStart = start; bestEnd = end + 1; }
  }
  if (!best) return text.slice(0, max);
  return lines.slice(bestStart, bestEnd).join("\n");
}
