import { SkillDialogKind } from '../enums/skill-dialog-kind.enum';

export interface CreateSkillData {
  name: string;
  description: string;
  requiredExp: number;
  expIncreasePercent: number;
  decayEnabled: boolean;
  inactivityDays?: number;
  lostExp?: number;
}

export interface SkillDialogData {
  kind: SkillDialogKind;
  id?: string;
}

export interface LayerDialogData {
  skill_id: string;
}

export interface CreateExerciseData {
  name: string;
  description: string;
  experience: number;
  max_level: number;
  available_on_level: number;
  is_freezing_decay: boolean;
}

export interface ExerciseDialogData {
  skill_id: string;
  level_score: number;
  exercise_id?: string;
}

export interface MoveExerciseDialogData {
  skill_id: string;
  exercise_id: string;
}

export interface DecaySnapshot {
  value: number;
  freezed_till_ms: number;
  freezed_interval_ms: number;
  lost?: number;
}

export interface LevelSnapshot {
  score: number;
  current_exp: number;
  next_exp: number;
  prev_exp: number;
  coefficient: number;
  base_exp?: number;
  decay: DecaySnapshot | null;
}

export interface ExerciseSnapshot {
  id: string;
  name: string;
  description: string;
  experience: number;
  max_level: number;
  is_freezing_decay: boolean;
  available_on_level: number;
  performed_at?: number;
  done_history?: { date_ms: number; was_done: boolean }[];
}

export interface LayerSnapshot {
  level_score: number;
  exercises: ExerciseSnapshot[];
}

export interface SkillSnapshot {
  id: string;
  name: string;
  description: string;
  level: LevelSnapshot | null;
  exercises: ExerciseSnapshot[];
  layers?: LayerSnapshot[];
}

export function readSkillSnapshots(value: unknown): SkillSnapshot[] {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeSkillSnapshot).filter(isSkillSnapshot);
}

export function parseSkillSnapshot(text: string): SkillSnapshot | null {
  try {
    const data = normalizeSkillSnapshot(JSON.parse(text));
    if (!isSkillSnapshot(data)) return null;
    return data;
  } catch {
    return null;
  }
}

// Старые сохранения ещё с camelCase
function normalizeSkillSnapshot(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const skill = value as Record<string, unknown>;
  const level = skill['level'];
  return {
    ...skill,
    level: level && typeof level === 'object' ? normalizeLevel(level as Record<string, unknown>) : level,
    exercises: Array.isArray(skill['exercises']) ? skill['exercises'].map(normalizeExercise) : skill['exercises'],
    layers: Array.isArray(skill['layers']) ? skill['layers'].map(normalizeLayer) : skill['layers'],
  };
}

function normalizeLayer(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const layer = value as Record<string, unknown>;
  return {
    ...layer,
    level_score: layer['level_score'] ?? layer['levelScore'],
    exercises: Array.isArray(layer['exercises']) ? layer['exercises'].map(normalizeExercise) : layer['exercises'],
  };
}

function normalizeExercise(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  const exercise = value as Record<string, unknown>;
  return {
    ...exercise,
    max_level: exercise['max_level'] ?? exercise['maxLevel'],
  };
}

function normalizeLevel(level: Record<string, unknown>): Record<string, unknown> {
  return {
    ...level,
    base_exp: level['base_exp'] ?? level['baseExp'],
  };
}

function isSkillSnapshot(value: unknown): value is SkillSnapshot {
  if (!value || typeof value !== 'object') return false;
  const skill = value as SkillSnapshot;
  if (!Array.isArray(skill.exercises) || !skill.exercises.every(isExerciseSnapshot)) return false;
  const ids = new Set(skill.exercises.map((exercise) => exercise.id));
  return typeof skill.id === 'string'
    && skill.id.length > 0
    && typeof skill.name === 'string'
    && typeof skill.description === 'string'
    && (skill.level === null || isLevelSnapshot(skill.level))
    && ids.size === skill.exercises.length
    && (skill.level !== null || skill.exercises.length === 0)
    && isLayerList(skill.layers);
}

function isLayerList(value: unknown): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value) || !value.every(isLayerSnapshot)) return false;
  const scores = new Set(value.map((layer) => layer.level_score));
  return scores.size === value.length;
}

function isLayerSnapshot(value: unknown): value is LayerSnapshot {
  if (!value || typeof value !== 'object') return false;
  const layer = value as LayerSnapshot;
  if (!Array.isArray(layer.exercises) || !layer.exercises.every(isExerciseSnapshot)) return false;
  const ids = new Set(layer.exercises.map((exercise) => exercise.id));
  return Number.isInteger(layer.level_score)
    && layer.level_score > 0
    && ids.size === layer.exercises.length;
}

function isLevelSnapshot(value: unknown): value is LevelSnapshot {
  if (!value || typeof value !== 'object') return false;
  const level = value as LevelSnapshot;
  return isFiniteNumber(level.score)
    && isFiniteNumber(level.current_exp)
    && isFiniteNumber(level.next_exp)
    && isFiniteNumber(level.prev_exp)
    && isFiniteNumber(level.coefficient)
    && (level.base_exp === undefined || isFiniteNumber(level.base_exp))
    && (level.decay === null || isDecaySnapshot(level.decay));
}

function isDecaySnapshot(value: unknown): value is DecaySnapshot {
  if (!value || typeof value !== 'object') return false;
  const decay = value as DecaySnapshot;
  return isFiniteNumber(decay.value)
    && isFiniteNumber(decay.freezed_till_ms)
    && isFiniteNumber(decay.freezed_interval_ms)
    && (decay.lost === undefined || isFiniteNumber(decay.lost));
}

function isExerciseSnapshot(value: unknown): value is ExerciseSnapshot {
  if (!value || typeof value !== 'object') return false;
  const exercise = value as ExerciseSnapshot;
  return typeof exercise.id === 'string'
    && exercise.id.length > 0
    && typeof exercise.name === 'string'
    && typeof exercise.description === 'string'
    && isFiniteNumber(exercise.experience)
    && isFiniteNumber(exercise.max_level)
    && typeof exercise.is_freezing_decay === 'boolean'
    && isFiniteNumber(exercise.available_on_level)
    && (exercise.performed_at === undefined || isFiniteNumber(exercise.performed_at))
    && isDoneHistory(exercise.done_history);
}

function isDoneHistory(value: unknown): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  return value.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const day = item as { date_ms: number; was_done: boolean };
    return isFiniteNumber(day.date_ms) && typeof day.was_done === 'boolean';
  });
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
