/**
 * Which way round the query is, read from the strands its hits align on
 * (2026-12-13).
 *
 * A hit whose subject coordinates run backwards (hitFrom > hitTo) aligns on
 * the minus strand: one of the two sequences is the reverse complement of the
 * other. The BLAST results page used to blame the hit every time and offer
 * "RC" on it. On query 769658 (iNat 147278598, Peziza) nearly every hit was
 * minus strand, because the query itself was the reversed read: reverse
 * complementing those hits would have turned correct references the wrong
 * way round.
 *
 * The rule: count the hits that can vote (not the query's own record, not
 * trash or non-target, at least 50% query cover). When more of them align on
 * the minus strand than on the plus strand, and at least three do, the query
 * is the one to reverse complement. Each hit is then judged against the
 * majority: a hit needs reverse complementing only when it lies on the other
 * strand from most hits, and the query's own row (which always aligns plus)
 * is the one flagged.
 */

/** The fewest minus-strand votes that say the query is reversed. */
export const QUERY_REVERSED_MIN_VOTES = 3;
/**
 * Query cover (%) a hit needs to vote. Lower than the 70% gate on the other
 * curation reasons: a strand is plain from any real alignment, and a query
 * carrying more than its references do aligns short against all of them.
 * Query 768748 (iNat 97163455, Elaphomyces, 2026-12-13) was stored reversed
 * and missed: its references aligned over 544 of its 786 bases (69%).
 */
export const ORIENTATION_MIN_QUERY_COVER = 50;

export type StrandVote = {
  /** The hit aligns on the minus strand (hitFrom > hitTo). */
  minus: boolean;
  /** Query cover in percent; the sign is ignored. */
  queryCoverPercent: number;
  /** False for the query's own record, trash and non-target hits. */
  votes: boolean;
};

export type QueryOrientation = {
  /** Most hits align minus: the query is the reversed sequence. */
  queryReversed: boolean;
  plusVotes: number;
  minusVotes: number;
};

export const QUERY_FORWARD: QueryOrientation = { queryReversed: false, plusVotes: 0, minusVotes: 0 };

export function judgeQueryOrientation(hits: Iterable<StrandVote>): QueryOrientation {
  let plusVotes = 0;
  let minusVotes = 0;
  for (const hit of hits) {
    if (!hit.votes) continue;
    if (!(Math.abs(hit.queryCoverPercent) >= ORIENTATION_MIN_QUERY_COVER)) continue;
    if (hit.minus) minusVotes++;
    else plusVotes++;
  }
  const queryReversed = minusVotes >= QUERY_REVERSED_MIN_VOTES && minusVotes > plusVotes;
  return { queryReversed, plusVotes, minusVotes };
}

/**
 * Whether one hit's record is the wrong way round. With the query forward that
 * is a minus-strand hit; with the query reversed it is a plus-strand hit, the
 * query's own row among them.
 */
export function hitIsReversedAgainstMajority(minus: boolean, orientation: Pick<QueryOrientation, "queryReversed">): boolean {
  return minus !== orientation.queryReversed;
}
