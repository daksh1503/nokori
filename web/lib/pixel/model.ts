/**
 * The plain facts the pictures need. The caller reads them from the API; the
 * drawings know nothing of the API, of limits or of hours, and work nothing out.
 */

/** One shift, drawn as a shop. */
export type TownShop = {
  id: string;
  /** The saved colour of the job, #rgb or #rrggbb. */
  color: string;
  /** First letter of the job's name. */
  letter: string;
  /** Already worked: the shutter is down. */
  done: boolean;
  /** Which half of the plot it stands on. Without it the order in the list decides. */
  half?: "first" | "second";
};

/** One plot of the town map. */
export type TownDay = {
  /** YYYY-MM-DD */
  date: string;
  past: boolean;
  today: boolean;
  /** There is time left on this day: grass and a wooden sign. Otherwise snow. */
  room: boolean;
  vacation: boolean;
  shops: TownShop[];
};

export type DateRange = { from: string; to: string };

export type TownMapData = {
  days: TownDay[];
  /** The stretches over the limit: a futon sleeps on each. */
  over: DateRange[];
  /** The 7 days that decide the day the student tapped. */
  frame: DateRange | null;
};

/** The job colours seen in the street. Without them the shops wear their own. */
export type StreetColors = {
  /** Colours of the slips on the notice board. */
  slips: string[];
  konbini?: string;
};

/** A uniform on the wall of the room. */
export type RoomJob = { color: string; letter: string };

/** How many places the lunch box has. */
export type BentoPlaces = { rice: number; wrapped: number };

/** What lies in the lunch box now. Every count is given; nothing is worked out here. */
export type BentoFill = {
  /** Whole rice balls. */
  rice: number;
  /** One more, half eaten. */
  half: boolean;
  /** Less than half of one is left: a few grains. */
  crumbs?: boolean;
  /** Whole wrapped ones (the safety buffer). */
  wrapped: number;
  /** One more wrapped one, half eaten. */
  wrappedHalf?: boolean;
};
