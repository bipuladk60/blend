const P = 'blend:v1';
export const keys = {
  leaderboard: (day: number) => `${P}:day:${day}:lb`,
  /** Race board: best server-timed par clear in ms. */
  speed: (day: number) => `${P}:day:${day}:speed`,
  solvedCount: (day: number) => `${P}:day:${day}:solved`,
  userDay: (uid: string, day: number) => `${P}:user:${uid}:day:${day}`,
  user: (uid: string) => `${P}:user:${uid}`,
  names: () => `${P}:names`,
  postForDay: () => `${P}:posts`,
  /** postId -> id of the pinned results comment score replies go under. */
  threads: () => `${P}:threads`,
};
