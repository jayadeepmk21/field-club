/**
 * Scroll a word's line into view after wrapping or a software-keyboard resize.
 * Previous-line context is useful only when two complete line boxes fit.
 * A viewport shorter than one line shows the line from its top.
 */
export function typingViewportShift(wordTop, lineHeight, viewportHeight) {
  const top = Number.isFinite(wordTop) ? Math.max(0, wordTop) : 0;
  const line = Number.isFinite(lineHeight) ? Math.max(0, lineHeight) : 0;
  const height = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 0;
  const context = line > 0 && height >= line * 2 ? line : 0;
  return Math.max(0, top - context);
}
