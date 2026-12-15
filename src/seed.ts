// Initial Kink Rank content and default settings. Loaded into the Content database once, on first start.
// After that, everything is managed in the admin dashboard (/admin).
//
// Content kinds:
//   category   a result category (text = display name). data: { key, blurb, color }
//              The key is fixed (statements point to it), name and blurb can be edited.
//   statement  a test statement, answered on a 7-step scale from "absolutely not" (-3) to "absolutely" (+3).
//              data: { w: { <categoryKey>: weight } }. A positive weight counts agreement for that category,
//              a negative weight counts disagreement (e.g. disagreeing with a pain statement adds to Vanilla).
//
// The wording is our own. Only the idea (a kink test that gives percentages per category) comes from bdsmtest.org.

export type Kind = "category" | "statement";
export const KINDS: Kind[] = ["category", "statement"];

export interface Settings {
  sips: {
    wrong: number; // every player whose guess was wrong
    undercover: number; // the top player(s) when nobody guessed them
  };
  timers: {
    testSeconds: number; // the whole test; stragglers get "neutral" for the rest
    guessSeconds: number;
    revealSeconds: number;
  };
  game: { minPlayers: number; maxPlayers: number; rounds: number };
}

export const DEFAULT_SETTINGS: Settings = {
  sips: { wrong: 1, undercover: 2 },
  timers: { testSeconds: 480, guessSeconds: 35, revealSeconds: 16 },
  game: { minPlayers: 2, maxPlayers: 12, rounds: 8 },
};

export interface SeedCategory { key: string; name: string; blurb: string; color: string }

export const SEED_CATEGORIES: SeedCategory[] = [
  { key: "dominant", name: "Dominant", blurb: "Takes the lead and enjoys being in control.", color: "#fc048c" },
  { key: "submissive", name: "Submissive", blurb: "Loves to hand over control and follow the lead.", color: "#fc048c" },
  { key: "switch", name: "Switch", blurb: "Leads or follows, depending on mood and partner.", color: "#00e0ff" },
  { key: "sadist", name: "Sadist", blurb: "Gets a kick out of dishing out (consensual) pain.", color: "#fc048c" },
  { key: "masochist", name: "Masochist", blurb: "A little pain at the right moment? Yes please.", color: "#fc048c" },
  { key: "brat", name: "Brat", blurb: "Breaks the rules on purpose, to be put in their place.", color: "#fc048c" },
  { key: "brattamer", name: "Brat Tamer", blurb: "Loves a cheeky partner and knows how to tame them.", color: "#fc048c" },
  { key: "rigger", name: "Rigger", blurb: "Ties others up, with knots, patterns and patience.", color: "#fc048c" },
  { key: "ropebunny", name: "Rope Bunny", blurb: "Loves being tied up and held in place.", color: "#fc048c" },
  { key: "exhibitionist", name: "Exhibitionist", blurb: "Enjoys being watched, the bigger the audience the better.", color: "#fc048c" },
  { key: "voyeur", name: "Voyeur", blurb: "Enjoys watching others get intimate.", color: "#fc048c" },
  { key: "hunter", name: "Primal Hunter", blurb: "Chases, wrestles, bites. Instinct over words.", color: "#fc048c" },
  { key: "prey", name: "Primal Prey", blurb: "Loves to run, struggle and be caught.", color: "#fc048c" },
  { key: "owner", name: "Owner", blurb: "Wants someone who belongs to them, collar and all.", color: "#fc048c" },
  { key: "pet", name: "Pet", blurb: "Thrives on praise, treats and a collar.", color: "#fc048c" },
  { key: "degrader", name: "Degrader", blurb: "Enjoys playful, agreed humiliation of a partner.", color: "#fc048c" },
  { key: "degradee", name: "Degradee", blurb: "Finds being humiliated (the agreed way) hot.", color: "#fc048c" },
  { key: "caregiver", name: "Daddy / Mommy", blurb: "Guides, protects and spoils a partner.", color: "#fc048c" },
  { key: "experimentalist", name: "Experimentalist", blurb: "Will try almost anything once.", color: "#00e0ff" },
  { key: "nonmono", name: "Non-Monogamist", blurb: "One partner at a time? Not necessarily.", color: "#00e0ff" },
  { key: "vanilla", name: "Vanilla", blurb: "Classic, tender, romantic. No gear needed.", color: "#ffffff" },
];

// 42 statements, about 3 to 4 minutes. Every category gets two or more, nothing is asked twice.
export const SEED_STATEMENTS: { text: string; w: Record<string, number> }[] = [
  { text: "In bed I like to be the one calling the shots.", w: { dominant: 2, owner: 0.5, submissive: -0.5 } },
  { text: "Being told exactly what to do turns me on.", w: { submissive: 2, pet: 0.5, dominant: -0.5 } },
  { text: "I could top one night and bottom the next without thinking twice.", w: { switch: 3 } },
  { text: "I like to set the rules, and I notice every time someone breaks them.", w: { dominant: 1, brattamer: 1, owner: 1 } },
  { text: "Making my partner wait and beg is half the fun.", w: { dominant: 1, sadist: 1, degrader: 0.5 } },
  { text: "Giving up control completely feels like a relief.", w: { submissive: 2, ropebunny: 0.5 } },
  { text: "A little pain at the right moment makes everything hotter.", w: { masochist: 2, vanilla: -1 } },
  { text: "I get a kick out of making someone squirm (the agreed way).", w: { sadist: 2 } },
  { text: "Spanking? I'd rather give than receive.", w: { sadist: 1, dominant: 1 } },
  { text: "Spanking? I'd rather receive than give.", w: { masochist: 1, submissive: 1, brat: 0.5 } },
  { text: "Rules are made to be broken, especially when someone will make me pay for it.", w: { brat: 3 } },
  { text: "Talking back on purpose and getting put in my place sounds like a good night.", w: { brat: 2, submissive: 0.5 } },
  { text: "A cheeky partner who needs taming? Challenge accepted.", w: { brattamer: 3 } },
  { text: "I'd love to tie someone up properly: real knots, nice patterns, all the time in the world.", w: { rigger: 3 } },
  { text: "Being tied up and unable to move sounds exciting to me.", w: { ropebunny: 3, submissive: 0.5 } },
  { text: "Ropes, cuffs, blindfolds: the more gear, the better.", w: { rigger: 1, ropebunny: 1, experimentalist: 1, vanilla: -1 } },
  { text: "The thought of someone watching me gets me going.", w: { exhibitionist: 3 } },
  { text: "I'd hook up somewhere we might get caught.", w: { exhibitionist: 2, experimentalist: 0.5 } },
  { text: "Watching other people get intimate is a turn-on for me.", w: { voyeur: 3 } },
  { text: "At a play party I'd happily sit in a corner and just watch.", w: { voyeur: 2 } },
  { text: "Wrestling, growling, biting: sometimes I want it wild and wordless.", w: { hunter: 1, prey: 1, vanilla: -1 } },
  { text: "Chasing someone down and pinning them sounds thrilling.", w: { hunter: 3 } },
  { text: "Being chased and caught makes my heart race, in a good way.", w: { prey: 3 } },
  { text: "Scratches and bite marks the next day are proud souvenirs.", w: { hunter: 1, prey: 1, masochist: 0.5 } },
  { text: "I'd enjoy having someone who belongs to me, collar and all.", w: { owner: 3 } },
  { text: "Being someone's pet, with praise and treats for good behaviour, sounds hot.", w: { pet: 3 } },
  { text: "A collar on me would feel like a promise, not a punishment.", w: { pet: 2, submissive: 1 } },
  { text: "Dirty talk that's a bit humiliating? I like dishing it out.", w: { degrader: 3 } },
  { text: "Being called names in bed, by the right person, turns me on.", w: { degradee: 3 } },
  { text: "I like making my partner feel small, in a playful, agreed way.", w: { degrader: 2, dominant: 0.5 } },
  { text: "Feeling a bit humiliated can be weirdly hot for me.", w: { degradee: 2, masochist: 0.5 } },
  { text: "I love taking care of a partner: guiding, protecting, spoiling them.", w: { caregiver: 3 } },
  { text: "Being called Daddy or Mommy in bed works for me.", w: { caregiver: 2 } },
  { text: "I'd try almost anything once.", w: { experimentalist: 3, vanilla: -1 } },
  { text: "I'm the one who brings new toys and ideas to the bedroom.", w: { experimentalist: 2 } },
  { text: "I could be happy with more than one partner at a time.", w: { nonmono: 3 } },
  { text: "Open relationships, threesomes or swinging sound good to me.", w: { nonmono: 2, experimentalist: 0.5 } },
  { text: "If my partner has fun with someone else, I'm happy for them.", w: { nonmono: 2 } },
  { text: "Classic, tender, romantic sex is all I need.", w: { vanilla: 3, experimentalist: -1 } },
  { text: "Honestly, most kink stuff seems more funny than hot to me.", w: { vanilla: 2, experimentalist: -1 } },
  { text: "Swapping roles halfway through the night keeps things exciting.", w: { switch: 2 } },
  { text: "Who leads depends completely on who I'm with.", w: { switch: 2 } },
];

export function seedItems(): { kind: Kind; text: string; data: unknown }[] {
  return [
    ...SEED_CATEGORIES.map((c) => ({ kind: "category" as Kind, text: c.name, data: { key: c.key, blurb: c.blurb, color: c.color } })),
    ...SEED_STATEMENTS.map((s) => ({ kind: "statement" as Kind, text: s.text, data: { w: s.w } })),
  ];
}
