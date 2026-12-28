import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Exercise, Skill } from '../classes/skill.class';
import { CreateExerciseData, CreateSkillData } from '../models/skill.model';
import { UserService } from './user.service';

@Injectable({
  providedIn: 'root',
})
export class SkillService {
  private user = inject(UserService);

  readonly skills = signal<Skill[]>([]);
  readonly now = signal(Date.now());
  readonly exerciseDone = signal<{ skill_id: string; count: number } | null>(null);

  constructor() {
    const timer = window.setInterval(() => {
      this.now.set(Date.now());
      this.#settleDecay();
    }, 60_000);
    inject(DestroyRef).onDestroy(() => window.clearInterval(timer));
  }

  addSkill(data: CreateSkillData): Skill {
    const skill = new Skill(data);
    this.skills.update((skills) => [...skills, skill]);
    this.#save();
    return skill;
  }

  updateSkill(id: string, data: CreateSkillData): void {
    const skill = this.skills().find((item) => item.id === id);
    if (!skill) return;
    skill.update(data);
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  addLayer(id: string, level_score: number): void {
    if (!Number.isInteger(level_score) || level_score <= 1) return;
    const skill = this.skills().find((item) => item.id === id);
    if (!skill) return;
    skill.addLayer(level_score);
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  removeLayer(id: string, level_score: number): void {
    if (level_score <= 1) return;
    const skill = this.skills().find((item) => item.id === id);
    if (!skill) return;
    skill.removeLayer(level_score);
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  removeExercise(exercise_id: string): void {
    const skill = this.skills().find((item) =>
      item.getLayers().some((layer) => layer.exercises.some((exercise) => exercise.id === exercise_id)),
    );
    if (!skill) return;
    const layer = skill.getLayers().find((item) => item.exercises.some((exercise) => exercise.id === exercise_id));
    const exercise = layer?.exercises.find((item) => item.id === exercise_id);
    if (!layer || !exercise) return;
    skill.removeExerciseFromLayer(layer.level_score, exercise);
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  removeSkill(id: string): void {
    const skills = this.skills().filter((skill) => skill.id !== id);
    if (skills.length === this.skills().length) return;
    this.skills.set(skills);
    this.#save();
  }

  // Загрузить навыки из сохранения
  loadSkills(): void {
    const stored = this.user.skills();
    // Уже загруженные навыки обновляются на месте
    const current = new Map(this.skills().map((skill) => [skill.id, skill]));
    const skills = stored.map((snapshot) => {
      const existing = current.get(snapshot.id);
      if (!existing) return Skill.fromSnapshot(snapshot);
      existing.applySnapshot(snapshot);
      return existing;
    });
    const now = Date.now();
    for (const skill of skills) skill.settleDecay(now);
    this.skills.set(skills);
    const decayChanged = skills.some((skill, index) => skill.getDecayTimestamp() !== (stored[index]?.level?.decay?.freezed_till_ms ?? 0));
    const layersMissing = stored.some((skill) => !skill.layers);
    const thresholdsChanged = skills.some((skill, index) => {
      const level = skill.getLevel();
      const saved = stored[index]?.level;
      if (!level || !saved) return false;
      return saved.base_exp == null || saved.score !== level.score || saved.next_exp !== level.next_exp || saved.prev_exp !== level.prev_exp;
    });
    if (decayChanged || layersMissing || thresholdsChanged) this.#save();
  }

  addExerciseToLayer(id: string, level_score: number, data: CreateExerciseData): void {
    const skill = this.skills().find((item) => item.id === id);
    const level = skill?.getLevel();
    if (!skill || !level) return;
    const exercise = new Exercise(
      level,
      data.max_level,
      data.available_on_level,
      data.experience,
      data.is_freezing_decay,
      data.name,
      data.description,
    );
    skill.addExerciseToLayer(level_score, exercise);
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  moveExercise(skill_id: string, exercise_id: string, level_score: number): void {
    const skill = this.skills().find((item) => item.id === skill_id);
    if (!skill) return;
    skill.moveExerciseToLayer(exercise_id, level_score);
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  updateExercise(skill_id: string, exercise_id: string, data: CreateExerciseData): void {
    const exercise = this.skills().find((item) => item.id === skill_id)?.getExercise(exercise_id);
    if (!exercise) return;
    exercise.update(data);
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  doExercise(skill_id: string, exercise_id: string): number {
    const skill = this.skills().find((item) => item.id === skill_id);
    const exercise = skill?.getExercise(exercise_id);
    if (!skill || !exercise) return 0;
    const gained = exercise.reachedMaxLevel() ? 0 : exercise.experience;
    skill.doExercise(exercise_id);
    this.skills.update((skills) => [...skills]);
    this.#save();
    this.exerciseDone.update((done) => ({ skill_id, count: (done?.count ?? 0) + 1 }));
    return gained;
  }

  // Сохранить навыки после награды опытом
  persist(): void {
    this.skills.update((skills) => [...skills]);
    this.#save();
  }

  #save(): void {
    this.user.setSkills(this.skills().map((skill) => skill.toSnapshot()));
  }

  #settleDecay(): void {
    const now = Date.now();
    const changed = this.skills().some((skill) => skill.settleDecay(now));
    if (!changed) return;
    this.skills.update((skills) => [...skills]);
    this.#save();
  }
}
