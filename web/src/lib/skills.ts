/** The skill names shared with ingest and the recommender (skills.json). */
import list from "./skills.json";

type Skill = { name: string; aliases: string[]; soft?: boolean };

const SKILLS: Skill[] = list;

const BY_TERM = new Map(
  SKILLS.flatMap((skill) => [skill.name, ...skill.aliases].map((term) => [term.toLowerCase(), skill.name])),
);
const SOFT = new Set(SKILLS.filter((skill) => skill.soft).map((skill) => skill.name.toLowerCase()));

/** Our spelling of a skill; a skill we don't list is returned trimmed. */
export function canonicalSkill(name: string): string {
  const trimmed = name.trim();
  // "Go (Golang)" and "Amazon Web Services (AWS)" are known by either half, as in extract.py.
  for (const term of [trimmed, ...trimmed.split(/[()]/)]) {
    const known = BY_TERM.get(term.trim().toLowerCase());
    if (known) return known;
  }
  return trimmed;
}

/** Office and people skills, left out of charts and short lists. */
export function isSoftSkill(name: string): boolean {
  return SOFT.has(canonicalSkill(name).toLowerCase());
}

/** The technical skills, for suggestions. */
export const TECH_SKILLS = SKILLS.filter((skill) => !skill.soft).map((skill) => skill.name);
