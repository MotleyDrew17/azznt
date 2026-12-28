import { Quest, QuestPriority } from '../classes/quest.class';

export interface QuestRequiredSkill {
  skill_id: string;
  level: number;
}

export interface QuestStreakData {
  exercise_id: string;
  duration_days: number;
  must_be_done_per_day: number;
  must_be_done_count: number;
  started_at_timestamp?: number;
}

export interface QuestRewardSkillData {
  skill_id: string;
  experience: number;
}

export interface QuestRewardData {
  id: string;
  name: string;
  description: string;
  is_exp: boolean;
  is_taken?: boolean;
  skills?: QuestRewardSkillData[];
}

export interface QuestFields {
  name: string;
  description: string;
  priority?: QuestPriority;
  required_skills?: QuestRequiredSkill[] | null;
  streak?: QuestStreakData | null;
  rewards?: QuestRewardData[] | null;
}

export interface CreateQuestData extends QuestFields {
  parent?: Quest;
  child?: Quest;
  pos_x?: number;
  pos_y?: number;
}

export interface ServerQuestReward {
  id: number;
  name: string;
  description: string;
  is_exp: boolean;
  is_taken: boolean;
  skills?: { skill_id: number; experience: number }[];
}

export interface ServerQuestStreak {
  exercise_id: number;
  started_at_timestamp: number;
  duration_days: number;
  must_be_done_count: number;
  must_be_done_per_day: number;
}

export interface ServerQuest {
  id: number;
  name: string;
  description: string | null;
  layer: number | null;
  is_root: boolean | null;
  z_index: number;
  is_completed: boolean | null;
  pos_x: number;
  pos_y: number;
  priority: number;
  parents?: number[];
  children?: number[];
  rewards?: ServerQuestReward[];
  streak?: ServerQuestStreak | null;
}

export function serverQuestToSnapshot(quest: ServerQuest): QuestSnapshot {
  const rewards = (quest.rewards ?? []).map((reward) => ({
    id: String(reward.id),
    name: reward.name ?? '',
    description: reward.description ?? '',
    is_exp: !!reward.is_exp,
    is_taken: reward.is_taken || undefined,
    skills: reward.skills?.map((skill) => ({
      skill_id: String(skill.skill_id),
      experience: Number(skill.experience),
    })),
  }));
  const streak = quest.streak?.exercise_id
    ? {
      exercise_id: String(quest.streak.exercise_id),
      duration_days: quest.streak.duration_days,
      must_be_done_per_day: quest.streak.must_be_done_per_day,
      must_be_done_count: quest.streak.must_be_done_count,
      started_at_timestamp: quest.streak.started_at_timestamp,
    }
    : undefined;
  return {
    id: String(quest.id),
    name: quest.name ?? '',
    description: quest.description ?? '',
    parents: (quest.parents ?? []).map((id) => String(id)),
    children: (quest.children ?? []).map((id) => String(id)),
    pos_x: quest.pos_x ?? 0,
    pos_y: quest.pos_y ?? 0,
    z_index: quest.z_index ?? 0,
    layer: quest.layer ?? 0,
    is_root: !!quest.is_root,
    is_completed: quest.is_completed || undefined,
    priority: quest.priority,
    rewards: rewards.length ? rewards : undefined,
    streak,
  };
}

export interface QuestSnapshot {
  id: string;
  name: string;
  description: string;
  parents?: string[];
  children?: string[];
  pos_x: number;
  pos_y: number;
  z_index: number;
  layer: number | null;
  is_root: boolean;
  is_completed?: boolean;
  streak_failed?: boolean;
  priority?: QuestPriority;
  required_skills?: QuestRequiredSkill[];
  required_skill?: QuestRequiredSkill;
  streak?: QuestStreakData;
  rewards?: QuestRewardData[];
}

export function parseQuestSnapshots(text: string): QuestSnapshot[] | null {
  try {
    return readQuestSnapshots(JSON.parse(text));
  } catch {
    return null;
  }
}

// Список квестов из уже разобранного JSON
export function readQuestSnapshots(value: unknown): QuestSnapshot[] | null {
  if (!Array.isArray(value)) return null;
  const quests = value.map(normalizeQuestSnapshot);
  if (!quests.every(isQuestSnapshot)) return null;
  if (!linksResolve(quests)) return null;
  return quests.map((quest) => ({
    ...quest,
    required_skills: quest.required_skills ?? (quest.required_skill ? [quest.required_skill] : undefined),
  }));
}

// Старые сохранения ещё с camelCase
function normalizeQuestSnapshot(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const quest = value as Record<string, unknown>;
  const streak = quest['streak'];
  const rewards = quest['rewards'];
  const required = quest['required_skills'] ?? quest['requiredSkills'];
  const legacyRequired = quest['required_skill'] ?? quest['requiredSkill'];
  return {
    ...quest,
    z_index: quest['z_index'] ?? quest['zIndex'],
    is_root: quest['is_root'] ?? quest['isRoot'],
    is_completed: quest['is_completed'] ?? quest['isCompleted'],
    streak_failed: quest['streak_failed'] ?? quest['streakFailed'],
    required_skills: Array.isArray(required) ? required.map(normalizeSkillRef) : required,
    required_skill: legacyRequired && typeof legacyRequired === 'object' ? normalizeSkillRef(legacyRequired) : legacyRequired,
    streak: streak && typeof streak === 'object' ? normalizeStreak(streak as Record<string, unknown>) : streak,
    rewards: Array.isArray(rewards) ? rewards.map(normalizeReward) : rewards,
  };
}

function normalizeStreak(streak: Record<string, unknown>): Record<string, unknown> {
  return {
    ...streak,
    duration_days: streak['duration_days'] ?? streak['durationDays'],
    must_be_done_per_day: streak['must_be_done_per_day'] ?? streak['mustBeDonePerDay'],
    must_be_done_count: streak['must_be_done_count'] ?? streak['mustBeDoneCount'],
    started_at_timestamp: streak['started_at_timestamp'] ?? streak['startedAt'] ?? streak['startedAtTimestamp'],
    exercise_id: streak['exercise_id'] ?? streak['exerciseId'],
  };
}

function normalizeSkillRef(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const skill = value as Record<string, unknown>;
  return {
    ...skill,
    skill_id: skill['skill_id'] ?? skill['skillId'],
  };
}

function normalizeReward(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const reward = value as Record<string, unknown>;
  const skills = reward['skills'];
  return {
    ...reward,
    is_taken: reward['is_taken'] ?? reward['isTaken'],
    skills: Array.isArray(skills) ? skills.map(normalizeSkillRef) : skills,
  };
}

function isQuestSnapshot(value: unknown): value is QuestSnapshot {
  if (!value || typeof value !== 'object') return false;
  const quest = value as QuestSnapshot;
  return typeof quest.id === 'string'
    && quest.id.length > 0
    && typeof quest.name === 'string'
    && typeof quest.description === 'string'
    && isIdList(quest.parents)
    && isIdList(quest.children)
    && Number.isFinite(quest.pos_x)
    && Number.isFinite(quest.pos_y)
    && Number.isFinite(quest.z_index)
    && (quest.layer === null || Number.isFinite(quest.layer))
    && typeof quest.is_root === 'boolean'
    && (quest.is_completed === undefined || typeof quest.is_completed === 'boolean')
    && (quest.streak_failed === undefined || typeof quest.streak_failed === 'boolean')
    && isOptionalPriority(quest.priority)
    && isOptionalRequiredSkills(quest.required_skills)
    && isRequiredSkill(quest.required_skill)
    && isStreak(quest.streak)
    && isRewards(quest.rewards);
}

function isOptionalPriority(value: unknown): value is QuestPriority | undefined {
  return value === undefined
    || (typeof value === 'number'
      && Number.isInteger(value)
      && value >= QuestPriority.Common
      && value <= QuestPriority.Main);
}

function isRequiredSkill(value: unknown): value is QuestRequiredSkill | undefined {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object') return false;
  const skill = value as QuestRequiredSkill;
  return typeof skill.skill_id === 'string'
    && skill.skill_id.length > 0
    && Number.isInteger(skill.level)
    && skill.level >= 1;
}

function isOptionalRequiredSkills(value: unknown): value is QuestRequiredSkill[] | undefined {
  return value === undefined || (Array.isArray(value) && value.every((item) => isRequiredSkill(item) && item !== undefined));
}

function isStreak(value: unknown): value is QuestStreakData | undefined {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object') return false;
  const streak = value as QuestStreakData;
  return typeof streak.exercise_id === 'string'
    && streak.exercise_id.length > 0
    && Number.isInteger(streak.duration_days)
    && streak.duration_days >= 1
    && Number.isInteger(streak.must_be_done_per_day)
    && streak.must_be_done_per_day >= 1
    && Number.isInteger(streak.must_be_done_count)
    && streak.must_be_done_count >= 1
    && (streak.started_at_timestamp === undefined || Number.isFinite(streak.started_at_timestamp));
}

function isRewards(value: unknown): value is QuestRewardData[] | undefined {
  return value === undefined || (Array.isArray(value) && value.every(isReward));
}

function isReward(value: unknown): value is QuestRewardData {
  if (!value || typeof value !== 'object') return false;
  const reward = value as QuestRewardData;
  return typeof reward.id === 'string'
    && reward.id.length > 0
    && typeof reward.name === 'string'
    && typeof reward.description === 'string'
    && typeof reward.is_exp === 'boolean'
    && (reward.is_taken === undefined || typeof reward.is_taken === 'boolean')
    && isRewardSkills(reward.skills);
}

function isRewardSkills(value: unknown): value is QuestRewardSkillData[] | undefined {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  return value.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const skill = item as QuestRewardSkillData;
    return typeof skill.skill_id === 'string'
      && skill.skill_id.length > 0
      && Number.isFinite(skill.experience)
      && skill.experience > 0;
  });
}

function isIdList(value: unknown): value is string[] | undefined {
  return value === undefined || (Array.isArray(value) && value.every((item) => typeof item === 'string'));
}

function linksResolve(quests: QuestSnapshot[]): boolean {
  const ids = new Set(quests.map((quest) => quest.id));
  if (ids.size !== quests.length) return false;
  if (quests.length > 0 && !quests.some((quest) => quest.is_root)) return false;

  return quests.every((quest) =>
    [...(quest.parents ?? []), ...(quest.children ?? [])].every((id) => ids.has(id)),
  );
}