import type { DramaEpisode } from "./types";

export type TimeRange = { start: number; end: number };
export type SubtitleCue = TimeRange & { text: string };

export const SUBTITLE_MIN_GAP_SECONDS = 0.22;
export const SUBTITLE_MAX_COVERAGE = 0.82;
export const SUBTITLE_MAX_LINE_CHARS = 30;
export const SUBTITLE_MAX_LINES = 2;
const maxAlignedCueSeconds = 10;
const maxAlignedSpeechGapSeconds = 0.8;

function roundTime(value: number) {
  return Number(Math.max(0, value).toFixed(3));
}

function normalizedDurations(episode: DramaEpisode, targetSeconds: number) {
  const total = episode.shots.reduce((sum, shot) => sum + shot.duration, 0);
  const scale = total > 0 ? targetSeconds / total : 1;
  return episode.shots.map(shot => Math.max(0.2, Number((shot.duration * scale).toFixed(3))));
}

export function wrapSubtitleText(value: string, width = SUBTITLE_MAX_LINE_CHARS) {
  const lines: string[] = [];
  let line = "";
  for (const word of value.replaceAll("\r\n", "\n").replaceAll("\n", " ").split(/\s+/).filter(Boolean)) {
    if (!line) line = word;
    else if (`${line} ${word}`.length <= width) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function chunkSubtitleText(value: string, maxChars = SUBTITLE_MAX_LINE_CHARS * SUBTITLE_MAX_LINES) {
  const normalized = value.replaceAll("\r\n", "\n").replaceAll("\n", " ").replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];
  const chunks: string[] = [];
  let current = "";
  for (const word of normalized.split(" ")) {
    if (word.length > maxChars) {
      if (current) chunks.push(current);
      for (let offset = 0; offset < word.length; offset += maxChars) chunks.push(word.slice(offset, offset + maxChars));
      current = "";
      continue;
    }
    if (!current) current = word;
    else if (`${current} ${word}`.length <= maxChars) current += ` ${word}`;
    else {
      chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function plannedSubtitleCues(episode: DramaEpisode, targetSeconds: number): SubtitleCue[] {
  const durations = normalizedDurations(episode, targetSeconds);
  const cues: SubtitleCue[] = [];
  let cursor = 0;
  for (const [index, shot] of episode.shots.entries()) {
    const shotDuration = durations[index] ?? 0;
    const text = (shot.subtitle || shot.dialogue).trim();
    const chunks = chunkSubtitleText(text);
    if (chunks.length) {
      const totalChars = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const innerGap = Math.min(SUBTITLE_MIN_GAP_SECONDS, shotDuration * 0.12);
      const available = Math.max(0.1, shotDuration - 0.16 - innerGap * Math.max(0, chunks.length - 1));
      let offset = 0;
      for (const chunk of chunks) {
        const share = available * (chunk.length / totalChars);
        const start = cursor + 0.08 + offset;
        const end = Math.min(cursor + shotDuration - 0.04, start + share);
        cues.push({ start: roundTime(start), end: roundTime(end), text: chunk });
        offset += share + innerGap;
      }
    }
    cursor += shotDuration;
  }
  return applySubtitleGaps(cues);
}

export function parseSpeechRangesFromSilence(stderr: string, totalDuration: number): TimeRange[] {
  const tokens = [...stderr.matchAll(/silence_(start|end):\s*([0-9.]+)/g)]
    .map(match => ({ kind: match[1], at: Number(match[2]) }))
    .filter(item => Number.isFinite(item.at))
    .sort((left, right) => left.at - right.at);
  const ranges: TimeRange[] = [];
  let cursor = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.kind !== "start") continue;
    const start = Math.max(cursor, Math.min(totalDuration, token.at));
    if (start - cursor >= 0.08) ranges.push({ start: cursor, end: start });
    const endToken = tokens.slice(index + 1).find(candidate => candidate.kind === "end");
    if (!endToken) {
      cursor = totalDuration;
      break;
    }
    cursor = Math.max(cursor, Math.min(totalDuration, endToken.at));
  }
  if (totalDuration - cursor >= 0.08) ranges.push({ start: cursor, end: totalDuration });

  const merged: TimeRange[] = [];
  for (const range of ranges) {
    if (range.end - range.start < 0.08) continue;
    const previous = merged.at(-1);
    if (previous && range.start - previous.end < 0.08) previous.end = range.end;
    else merged.push({ ...range });
  }
  return merged;
}

export function firstVersionSubtitleCues(episode: DramaEpisode, targetSeconds: number): SubtitleCue[] {
  const durations = normalizedDurations(episode, targetSeconds);
  const cues: SubtitleCue[] = [];
  let cursor = 0;
  for (const [index, shot] of episode.shots.entries()) {
    const duration = durations[index] ?? 0;
    const text = (shot.subtitle || shot.dialogue).trim();
    if (text) cues.push({ start: roundTime(cursor), end: roundTime(cursor + duration), text });
    cursor += duration;
  }
  return applySubtitleGaps(cues);
}

function groupSpeechRanges(ranges: TimeRange[], weights: number[]) {
  const groups: TimeRange[][] = [];
  const totalWeight = Math.max(1, weights.reduce((sum, weight) => sum + weight, 0));
  const totalSpeech = ranges.reduce((sum, range) => sum + range.end - range.start, 0);
  let cursor = 0;
  for (let index = 0; index < weights.length; index += 1) {
    const remainingCues = weights.length - index;
    const remainingRanges = ranges.length - cursor;
    const target = totalSpeech * (weights[index]! / totalWeight);
    const maxTake = Math.max(1, Math.floor(remainingRanges / remainingCues * 1.6));
    const group: TimeRange[] = [];
    let duration = 0;
    while (cursor < ranges.length && group.length < maxTake && remainingRanges - group.length > remainingCues - 1) {
      const next = ranges[cursor]!;
      const previousEnd = group.at(-1)?.end;
      const groupStart = group[0]?.start;
      if (previousEnd !== undefined && groupStart !== undefined
        && (next.start - previousEnd > maxAlignedSpeechGapSeconds || next.end - groupStart > maxAlignedCueSeconds)) break;
      group.push(next);
      cursor += 1;
      duration += next.end - next.start;
      if (group.length > 0 && duration >= target * 0.82) break;
    }
    if (!group.length && cursor < ranges.length) {
      group.push(ranges[cursor]!);
      cursor += 1;
    }
    groups.push(group);
  }
  return groups.filter(group => group.length > 0);
}

export function applySubtitleGaps(cues: SubtitleCue[]) {
  const sorted = cues
    .filter(cue => cue.text.trim() && Number.isFinite(cue.start) && Number.isFinite(cue.end) && cue.end > cue.start)
    .map(cue => ({ ...cue, text: cue.text.trim(), start: roundTime(cue.start), end: roundTime(cue.end) }))
    .sort((left, right) => left.start - right.start);
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = sorted[index]!;
    const next = sorted[index + 1]!;
    const latestEnd = next.start - SUBTITLE_MIN_GAP_SECONDS;
    if (current.end > latestEnd) current.end = roundTime(Math.max(current.start + 0.12, latestEnd));
  }
  return sorted.filter(cue => cue.end > cue.start);
}

function alignCueTextToRanges(text: string, ranges: TimeRange[]) {
  const start = ranges[0]!.start;
  const end = ranges.at(-1)!.end;
  return { start: roundTime(Math.max(0, start - 0.04)), end: roundTime(end + 0.06), text };
}

export function alignCuesToSpeech(planned: SubtitleCue[], speechRanges: TimeRange[], totalDuration: number): SubtitleCue[] {
  const captions = planned.filter(cue => cue.text.trim());
  if (!captions.length) return [];
  if (!speechRanges.length || speechRanges.length < Math.max(2, Math.ceil(captions.length * 0.35))) {
    return applySubtitleGaps(captions);
  }
  const groups = groupSpeechRanges(speechRanges, captions.map(cue => Math.max(4, cue.text.length)));
  if (groups.length !== captions.length) return applySubtitleGaps(captions);
  const aligned = applySubtitleGaps(captions.map((cue, index) => alignCueTextToRanges(cue.text, groups[index]!))).map(cue => {
    const minimumSeconds = Math.min(2.4, Math.max(0.9, cue.text.length / 14));
    const duration = cue.end - cue.start;
    return duration >= minimumSeconds ? cue : { ...cue, end: roundTime(Math.min(totalDuration, cue.end + minimumSeconds - duration)) };
  });
  const readable = applySubtitleGaps(aligned);
  const coverage = readable.reduce((sum, cue) => sum + cue.end - cue.start, 0) / Math.max(0.1, totalDuration);
  return coverage > 0.92 ? applySubtitleGaps(captions) : readable;
}

export type AsrWord = { text: string; start: number; end: number };

function normalizedToken(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function alignTokenSequences(source: string[], target: string[]) {
  const rows = source.length + 1;
  const columns = target.length + 1;
  const scores = Array.from({ length: rows }, () => Array<number>(columns).fill(0));
  for (let row = 1; row < rows; row += 1) scores[row]![0] = row;
  for (let column = 1; column < columns; column += 1) scores[0]![column] = column;
  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const substitution = source[row - 1] === target[column - 1] ? 0 : 2;
      scores[row]![column] = Math.min(
        scores[row - 1]![column - 1]! + substitution,
        scores[row - 1]![column]! + 1,
        scores[row]![column - 1]! + 1,
      );
    }
  }
  const matches = new Map<number, number>();
  let row = source.length;
  let column = target.length;
  while (row > 0 || column > 0) {
    const current = scores[row]![column]!;
    if (row > 0 && column > 0) {
      const substitution = source[row - 1] === target[column - 1] ? 0 : 2;
      if (current === scores[row - 1]![column - 1]! + substitution) {
        matches.set(row - 1, column - 1);
        row -= 1;
        column -= 1;
        continue;
      }
    }
    if (row > 0 && current === scores[row - 1]![column]! + 1) row -= 1;
    else column -= 1;
  }
  return matches;
}

function alignPlannedCuesToAsrWords(planned: SubtitleCue[], words: AsrWord[], totalDuration: number) {
  const captions = planned.filter(cue => cue.text.trim());
  const sourceTokens = captions.flatMap(cue => cue.text.trim().split(/\s+/).map(normalizedToken).filter(Boolean));
  const targetTokens = words.map(word => normalizedToken(word.text));
  if (!captions.length || !sourceTokens.length || !targetTokens.length) return captions;
  const tokenMap = alignTokenSequences(sourceTokens, targetTokens);
  let sourceOffset = 0;
  return captions.map(cue => {
    const cueTokens = cue.text.trim().split(/\s+/).map(normalizedToken).filter(Boolean);
    const matchedWords: AsrWord[] = [];
    for (let index = 0; index < cueTokens.length; index += 1) {
      const targetIndex = tokenMap.get(sourceOffset + index);
      const word = targetIndex === undefined ? undefined : words[targetIndex];
      if (word && Number.isFinite(word.start) && Number.isFinite(word.end) && word.end > word.start) matchedWords.push(word);
    }
    sourceOffset += cueTokens.length;
    if (matchedWords.length < Math.max(1, Math.floor(cueTokens.length * 0.34))) return cue;
    const start = Math.max(0, Math.min(...matchedWords.map(word => word.start)) - 0.04);
    const end = Math.min(totalDuration, Math.max(...matchedWords.map(word => word.end)) + 0.08);
    return end > start ? { ...cue, start: roundTime(start), end: roundTime(end) } : cue;
  });
}

export function correctFirstVersionCuesWithAsr(planned: SubtitleCue[], words: AsrWord[], totalDuration: number, maxShift = 2.5) {
  const aligned = alignPlannedCuesToAsrWords(planned, words, totalDuration);
  return planned.map((cue, index) => {
    const candidate = aligned[index];
    if (!candidate) return cue;
    const startShift = candidate.start - cue.start;
    const endShift = candidate.end - cue.end;
    if (Math.max(Math.abs(startShift), Math.abs(endShift)) < 0.45) return cue;
    const shift = Math.max(-maxShift, Math.min(maxShift, startShift));
    const duration = Math.max(0.8, Math.min(8, candidate.end - candidate.start));
    const start = Math.max(0, cue.start + shift);
    return { ...cue, start: roundTime(start), end: roundTime(Math.min(totalDuration, start + duration)) };
  });
}

export function capSubtitleCoverage(cues: SubtitleCue[], totalDuration: number, maxCoverage = SUBTITLE_MAX_COVERAGE) {
  const ordered = applySubtitleGaps(cues);
  const duration = ordered.reduce((sum, cue) => sum + cue.end - cue.start, 0);
  const coverage = duration / Math.max(0.1, totalDuration);
  if (coverage <= maxCoverage) return ordered;
  const scale = maxCoverage / coverage;
  return applySubtitleGaps(ordered.map(cue => ({
    ...cue,
    end: roundTime(cue.start + (cue.end - cue.start) * scale),
  })));
}

export function srtTime(seconds: number) {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = Math.floor(total % 60);
  const millis = Math.round((total - Math.floor(total)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

export function makeSrt(cues: SubtitleCue[]) {
  return applySubtitleGaps(cues)
    .map((cue, index) => `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text}\n`)
    .join("\n");
}

function parseSrtTime(value: string) {
  const match = /^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/.exec(value.trim());
  if (!match) return Number.NaN;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
}

export function parseSrt(value: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  for (const block of value.replace(/^\uFEFF/, "").trim().split(/\r?\n\r?\n+/)) {
    const lines = block.split(/\r?\n/);
    const timeIndex = lines.findIndex(line => line.includes(" --> "));
    if (timeIndex < 0) continue;
    const [start, end] = lines[timeIndex]!.split(" --> ").map(parseSrtTime);
    const text = lines.slice(timeIndex + 1).join(" ").trim();
    if (Number.isFinite(start) && Number.isFinite(end) && end! > start! && text) {
      cues.push({ start: start!, end: end!, text });
    }
  }
  return applySubtitleGaps(cues);
}

function assTime(seconds: number) {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = Math.floor(total % 60);
  const centis = Math.round((total - Math.floor(total)) * 100);
  return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(centis).padStart(2, "0")}`;
}

function escapeAssText(value: string) {
  return value.replaceAll("{", "\\{").replaceAll("}", "\\}");
}

export function subtitleMetrics(width: number, height: number) {
  const scale = Math.max(240, Math.min(width, height)) / 1080;
  return {
    fontSize: Math.max(32, Math.min(96, Math.round(64 * scale))),
    margin: Math.max(24, Math.min(96, Math.round(64 * scale))),
    verticalMargin: Math.max(0, Math.round(height * 0.316)),
  };
}

export function makeAssFromSrt(srt: string, width: number, height: number) {
  const metrics = subtitleMetrics(width, height);
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${Math.max(2, Math.round(width))}`,
    `PlayResY: ${Math.max(2, Math.round(height))}`,
    "ScaledBorderAndShadow: yes",
    "WrapStyle: 0",
    "YCbCr Matrix: TV.709",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,Arial,${metrics.fontSize},&H00FFFFFF,&H000000FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,3,0,2,${metrics.margin},${metrics.margin},${metrics.verticalMargin},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  for (const cue of parseSrt(srt)) {
    const wrapped = wrapSubtitleText(cue.text).map(escapeAssText).join("\\N");
    lines.push(`Dialogue: 0,${assTime(cue.start)},${assTime(cue.end)},Default,,0,0,0,,${wrapped}`);
  }
  return `${lines.join("\n")}\n`;
}

export function subtitleAudit(cues: SubtitleCue[], totalDuration: number) {
  const duration = cues.reduce((sum, cue) => sum + Math.max(0, cue.end - cue.start), 0);
  const gaps = cues.slice(1).map((cue, index) => Math.max(0, cue.start - cues[index]!.end));
  return {
    cueCount: cues.length,
    coverage: totalDuration > 0 ? duration / totalDuration : 0,
    minGap: gaps.length ? Math.min(...gaps) : null,
    maxCueSeconds: cues.length ? Math.max(...cues.map(cue => cue.end - cue.start)) : 0,
  };
}
