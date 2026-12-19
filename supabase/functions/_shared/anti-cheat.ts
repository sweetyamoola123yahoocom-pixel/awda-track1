// Anti-cheat numbers for verify-cleanup, all in one place.
export const ANTI_CHEAT = {
  /** A player may have at most `spotMaxApproved` APPROVED cleanups within `spotRadiusM` metres… */
  spotRadiusM: 100,
  spotMaxApproved: 3,
  /** …in any rolling window of this many hours. */
  spotWindowHours: 24,
  /** Test mode skips the spot limit so testers can keep cleaning at home (photo checks stay ON). */
  spotLimitInTestMode: false,
  /**
   * Photo fingerprints are 64 bits (pHash and dHash). Two photos count as the same photo when BOTH
   * differ in at most this many bits. 6 catches resized, re-saved, brightened, slightly cropped,
   * screenshotted and re-photographed copies, while a new photo of the same spot (taken again, a
   * little to one side) usually differs in more bits. Higher = stricter on cheats but more honest
   * repeat photos of the same place get refused.
   */
  photoMatchBits: 6,
  /**
   * BEFORE vs AFTER of the same cleanup: an honest AFTER photo is taken at the same spot, so it can
   * look very close to the BEFORE photo; only a (resized / re-saved) copy is this close.
   */
  pairMatchBits: 1,
};
