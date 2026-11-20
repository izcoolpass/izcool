/** Which edges of a horizontal scroller still hide content (drives the fade hints). */
export interface ScrollEdges {
  start: boolean;
  end: boolean;
}

const SLACK_PX = 2;

export function scrollEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): ScrollEdges {
  return {
    start: scrollLeft > SLACK_PX,
    end: scrollLeft + clientWidth < scrollWidth - SLACK_PX,
  };
}

/** Minimum gap between two refreshes triggered by the tab coming back. */
export function shouldRefresh(now: number, last: number, minGapMs: number): boolean {
  return now - last >= minGapMs;
}
