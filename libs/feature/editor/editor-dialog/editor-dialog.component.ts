import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ButtonComponent } from '../../../core/shared/components/button/button.component';
import { SelectComponent } from '../../../core/shared/components/select/select.component';
import { CheckboxComponent } from '../../../core/shared/components/checkbox/checkbox.component';
import { AutocompleteComponent } from '../../../core/shared/components/autocomplete/autocomplete.component';
import { CreateQuestData, QuestRequiredSkill, QuestRewardData, QuestStreakData } from '../../../core/shared/models/quest.model';
import { form, required, FormField } from '@angular/forms/signals';
import { ClearInputDirective } from '../../../core/shared/directives/clear-input.directive';
import { DisabledDirective } from '../../../core/shared/directives/disabled.directive';
import { HintDirective } from '../../../core/shared/directives/hint.directive';
import { GraphService } from '../../../core/shared/services/graph.service';
import { DialogService } from '../../../core/shared/services/dialog.service';
import { SkillService } from '../../../core/shared/services/skill.service';
import { QUEST_PRIORITY_LABEL, QuestPriority } from '../../../core/shared/classes/quest.class';
import { roundExp } from '../../../core/shared/classes/skill.class';

export enum EditorDialogKind {
  Storyline = 'storyline',
  Quest = 'quest',
  Edit = 'edit',
  Relation = 'relation',
}

export type QuestRelation = 'previous' | 'next';

export interface EditorDialogData extends CreateQuestData {
  kind: EditorDialogKind;
  id?: string;
  anchorId?: string;
  relation?: QuestRelation;
}

interface SkillDraft {
  key: string;
  skill_id: string | null;
  level: number;
}

type RewardKind = 'custom' | 'exp';

interface RewardSkillDraft {
  key: string;
  skill_id: string | null;
  experience: number;
}

interface RewardDraft {
  key: string;
  id: string;
  kind: RewardKind;
  name: string;
  description: string;
  skills: RewardSkillDraft[];
  is_taken: boolean;
}

function positiveInt(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

const TITLES: Record<Exclude<EditorDialogKind, EditorDialogKind.Relation>, string> = {
  [EditorDialogKind.Storyline]: 'Новая сюжетная линия',
  [EditorDialogKind.Quest]: 'Создание квеста',
  [EditorDialogKind.Edit]: 'Редактирование',
};

@Component({
  selector: 'gm-editor-dialog',
  imports: [ButtonComponent, SelectComponent, CheckboxComponent, AutocompleteComponent, DisabledDirective, ClearInputDirective, HintDirective, FormField],
  templateUrl: './editor-dialog.component.html',
  styleUrl: './editor-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'dialog-host' },
})
export class EditorDialogComponent {
  private data = inject<EditorDialogData>(DIALOG_DATA);
  private dialogRef = inject(DialogRef<void, EditorDialogData>);
  private graphService = inject(GraphService);
  private dialogService = inject(DialogService);
  private skillService = inject(SkillService);

  readonly EditorDialogKind = EditorDialogKind;
  readonly priorityOptions = Object.values(QUEST_PRIORITY_LABEL);
  readonly rewardKinds = ['Своя', 'Опыт'];
  kind = this.data.kind;
  relation = signal<QuestRelation>(this.#initialRelation());
  priority = signal<QuestPriority>(this.data.priority ?? QuestPriority.Common);
  requireSkill = signal(false);
  skillDrafts = signal<SkillDraft[]>([]);
  streakOn = signal(false);
  exercise_id = signal<string | null>(null);
  exerciseQuery = signal('');
  duration_days = signal(1);
  perDay = signal(1);
  successDays = signal(1);
  rewardOn = signal(false);
  rewardDrafts = signal<RewardDraft[]>([]);
  private streakStartedAt: number | undefined;
  private skills = computed(() => this.skillService.skills());
  readonly skillInvalid = computed(() => {
    if (!this.requireSkill()) return false;
    const rows = this.skillDrafts();
    if (!rows.length) return true;
    return rows.some((row) => !row.skill_id || !Number.isInteger(row.level) || row.level < 1);
  });
  readonly skillError = computed(() => {
    if (!this.requireSkill() || !this.skillDrafts().length || !this.skillInvalid()) return '';
    return 'Выберите навык и укажите уровень';
  });
  // Можно ли добавить ещё строку навыка
  readonly canAddSkill = computed(() => this.skillDrafts().length < this.skills().length);
  readonly exerciseOptions = computed(() => this.skills().flatMap((skill) =>
    skill.exercises.map((exercise) => ({
      id: exercise.id,
      label: `${exercise.name.trim() || 'Без названия'} (${skill.name})`,
    })),
  ));
  readonly streakInvalid = computed(() => {
    if (!this.streakOn()) return false;
    return !this.exercise_id()
      || !positiveInt(this.duration_days())
      || !positiveInt(this.perDay())
      || !positiveInt(this.successDays())
      || this.successDays() > this.duration_days();
  });
  readonly streakError = computed(() => {
    if (!this.streakOn() || !this.streakInvalid()) return '';
    if (!this.exercise_id()) return 'Выберите упражнение';
    if (!positiveInt(this.duration_days()) || !positiveInt(this.perDay()) || !positiveInt(this.successDays())) {
      return 'Укажите целые числа больше нуля';
    }
    return 'Успешных дней не может быть больше длительности';
  });
  readonly rewardInvalid = computed(() => {
    if (!this.rewardOn()) return false;
    const rewards = this.rewardDrafts();
    if (!rewards.length) return true;
    return rewards.some((reward) => reward.kind === 'custom'
      ? !reward.name.trim() || !reward.description.trim()
      : !reward.skills.length || reward.skills.some((row) => !row.skill_id || !positiveInt(row.experience)));
  });
  readonly rewardError = computed(() => {
    if (!this.rewardOn() || !this.rewardInvalid()) return '';
    if (!this.rewardDrafts().length) return 'Добавьте награду';
    return 'Заполните награду: своя — название и описание, опыт — навык и количество';
  });

  get title(): string {
    if (this.kind !== EditorDialogKind.Relation) return TITLES[this.kind];
    return this.relation() === 'previous' ? 'Предыдущий квест' : 'Следующий квест';
  }
  storylineModel = signal({ name: this.data.name, description: this.data.description })
  storylineForm = form(this.storylineModel, (fieldPath) => {
    required(fieldPath.name, {message: 'Название обязательно'})
  })

  constructor() {
    if (!this.skillService.skills().length) this.skillService.loadSkills();
    const quest = this.data.id ? this.graphService.getQuestById(this.data.id) : undefined;
    this.skillDrafts.set((quest?.required_skills ?? []).map((item) => ({
      key: crypto.randomUUID(),
      skill_id: item.skill.id,
      level: item.level,
    })));
    this.requireSkill.set(this.skillDrafts().length > 0);
    const streak = quest?.streak;
    const exercise = streak?.exercise;
    if (streak && exercise) {
      this.streakOn.set(true);
      this.exercise_id.set(exercise.id);
      const skillName = this.skills().find((skill) => skill.getExercise(exercise.id))?.name;
      const exerciseName = exercise.name.trim() || 'Без названия';
      this.exerciseQuery.set(skillName ? `${exerciseName} (${skillName})` : exerciseName);
      this.duration_days.set(streak.duration_days);
      this.perDay.set(streak.must_be_done_per_day);
      this.successDays.set(streak.must_be_done_count);
      this.streakStartedAt = streak.started_at_timestamp;
    }
    this.rewardDrafts.set((quest?.rewards ?? []).map((reward) => ({
      key: crypto.randomUUID(),
      id: reward.id,
      kind: reward.is_exp ? 'exp' : 'custom',
      name: reward.is_exp ? '' : reward.name,
      description: reward.is_exp ? '' : reward.description,
      is_taken: reward.is_taken,
      skills: (reward.skills ?? []).map((item) => ({
        key: crypto.randomUUID(),
        skill_id: item.skill.id,
        experience: item.experience,
      })),
    })));
    this.rewardOn.set(this.rewardDrafts().length > 0);
    effect(() => {
      const id = this.exercise_id();
      if (!id || !this.streakOn()) return;
      const label = this.exerciseOptions().find((option) => option.id === id)?.label;
      if (label !== this.exerciseQuery().trim()) this.exercise_id.set(null);
    });
  }

  close(): void {
    this.dialogRef.close();
  }

  get relationOptions(): string[] {
    return this.#anchorIsRoot() ? ['Предыдущий'] : ['Предыдущий', 'Следующий'];
  }

  relationLabel(): string {
    return this.relation() === 'previous' ? 'Предыдущий' : 'Следующий';
  }

  priorityLabel(): string {
    return QUEST_PRIORITY_LABEL[this.priority()];
  }

  setPriority(label: string): void {
    const match = (Object.entries(QUEST_PRIORITY_LABEL) as [string, string][])
      .find(([, text]) => text === label);
    if (!match) return;
    this.priority.set(Number(match[0]) as QuestPriority);
  }

  // Навыки, которые ещё можно выбрать в этой строке
  skillOptions(row: SkillDraft): string[] {
    const taken = new Set(this.skillDrafts().filter((item) => item.key !== row.key && item.skill_id).map((item) => item.skill_id));
    return this.skills()
      .filter((skill) => skill.id === row.skill_id || !taken.has(skill.id))
      .map((skill) => skill.name);
  }

  // Название выбранного навыка
  skillLabel(row: SkillDraft): string | null {
    if (!row.skill_id) return null;
    return this.skills().find((skill) => skill.id === row.skill_id)?.name ?? null;
  }

  // Уровень не задан
  levelInvalid(row: SkillDraft): boolean {
    return !Number.isInteger(row.level) || row.level < 1;
  }

  // Пустая строка навыка
  addSkill(): void {
    this.skillDrafts.update((rows) => [...rows, { key: crypto.randomUUID(), skill_id: null, level: 1 }]);
  }

  // Удалить строку навыка
  removeSkill(key: string): void {
    this.skillDrafts.update((rows) => rows.filter((row) => row.key !== key));
  }

  // Выбрать навык в строке
  setSkill(key: string, name: string): void {
    const taken = new Set(this.skillDrafts().filter((row) => row.key !== key).map((row) => row.skill_id));
    const skill = this.skills().find((item) => item.name === name && !taken.has(item.id));
    if (!skill) return;
    this.skillDrafts.update((rows) => rows.map((row) => row.key === key ? { ...row, skill_id: skill.id } : row));
  }

  // Уровень навыка в строке
  setSkillLevel(key: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const level = Number(target.value);
    this.skillDrafts.update((rows) => rows.map((row) => row.key === key ? { ...row, level } : row));
  }

  // Число из поля серии
  setStreakNumber(field: 'duration' | 'perDay' | 'success', event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const value = Number(target.value);
    if (field === 'duration') this.duration_days.set(value);
    else if (field === 'perDay') this.perDay.set(value);
    else this.successDays.set(value);
  }

  // Целое число дней или выполнений
  isPositiveDay(value: number): boolean {
    return positiveInt(value);
  }

  // Включить награды и сразу дать первую строку
  setRewardOn(on: boolean): void {
    this.rewardOn.set(on);
    if (on && !this.rewardDrafts().length) this.addReward();
  }

  rewardKindLabel(reward: RewardDraft): string {
    return reward.kind === 'exp' ? 'Опыт' : 'Своя';
  }

  // Своя награда или опыт навыков
  setRewardKind(key: string, label: string): void {
    const kind: RewardKind = label === 'Опыт' ? 'exp' : 'custom';
    this.rewardDrafts.update((rows) => rows.map((row) => {
      if (row.key !== key) return row;
      const skills = kind === 'exp' && !row.skills.length
        ? [{ key: crypto.randomUUID(), skill_id: null, experience: 1 }]
        : row.skills;
      return { ...row, kind, skills };
    }));
  }

  // Текст названия и описания
  setRewardText(key: string, field: 'name' | 'description', event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    const value = target.value;
    this.rewardDrafts.update((rows) => rows.map((row) => row.key === key ? { ...row, [field]: value } : row));
  }

  // Ещё одна награда
  addReward(): void {
    this.rewardDrafts.update((rows) => [...rows, {
      key: crypto.randomUUID(),
      id: crypto.randomUUID(),
      kind: 'custom',
      name: '',
      description: '',
      skills: [],
      is_taken: false,
    }]);
  }

  // Удалить награду
  removeReward(key: string): void {
    this.rewardDrafts.update((rows) => rows.filter((row) => row.key !== key));
  }

  // Навыки, которые ещё можно выбрать в награде
  rewardSkillOptions(reward: RewardDraft, row: RewardSkillDraft): string[] {
    const taken = new Set(reward.skills.filter((item) => item.key !== row.key && item.skill_id).map((item) => item.skill_id));
    return this.skills()
      .filter((skill) => skill.id === row.skill_id || !taken.has(skill.id))
      .map((skill) => skill.name);
  }

  rewardSkillLabel(row: RewardSkillDraft): string | null {
    if (!row.skill_id) return null;
    return this.skills().find((skill) => skill.id === row.skill_id)?.name ?? null;
  }

  // Можно ли добавить ещё навык в награду
  canAddRewardSkill(reward: RewardDraft): boolean {
    return reward.skills.length < this.skills().length;
  }

  // Строка навыка в награде опытом
  addRewardSkill(rewardKey: string): void {
    this.rewardDrafts.update((rows) => rows.map((row) => row.key === rewardKey
      ? { ...row, skills: [...row.skills, { key: crypto.randomUUID(), skill_id: null, experience: 1 }] }
      : row));
  }

  // Удалить навык из награды
  removeRewardSkill(rewardKey: string, skillKey: string): void {
    this.rewardDrafts.update((rows) => rows.map((row) => row.key === rewardKey
      ? { ...row, skills: row.skills.filter((skill) => skill.key !== skillKey) }
      : row));
  }

  // Выбрать навык награды
  setRewardSkill(rewardKey: string, skillKey: string, name: string): void {
    const reward = this.rewardDrafts().find((row) => row.key === rewardKey);
    if (!reward) return;
    const taken = new Set(reward.skills.filter((row) => row.key !== skillKey).map((row) => row.skill_id));
    const skill = this.skills().find((item) => item.name === name && !taken.has(item.id));
    if (!skill) return;
    this.rewardDrafts.update((rows) => rows.map((row) => row.key === rewardKey
      ? { ...row, skills: row.skills.map((item) => item.key === skillKey ? { ...item, skill_id: skill.id } : item) }
      : row));
  }

  // Количество опыта за навык
  setRewardExperience(rewardKey: string, skillKey: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const experience = Number(target.value);
    this.rewardDrafts.update((rows) => rows.map((row) => row.key === rewardKey
      ? { ...row, skills: row.skills.map((item) => item.key === skillKey ? { ...item, experience } : item) }
      : row));
  }

  // Как будет звучать награда опытом
  rewardPreview(reward: RewardDraft): string {
    const items = reward.skills.flatMap((row) => {
      const name = this.rewardSkillLabel(row);
      if (!name || !positiveInt(row.experience)) return [];
      return [{ name, experience: row.experience }];
    });
    if (!items.length) return '';
    return this.graphService.expRewardCopy(items).description;
  }

  setRelation(label: string): void {
    if (this.#anchorIsRoot()) {
      this.relation.set('previous');
      return;
    }
    this.relation.set(label === 'Предыдущий' ? 'previous' : 'next');
  }

  submit() {
    if (this.skillInvalid() || this.streakInvalid() || this.rewardInvalid()) return;
    const fields = this.#questFields();
    switch (this.kind) {
      case EditorDialogKind.Storyline:
        if (this.#createQuest(fields, true)) this.close();
        break;
      case EditorDialogKind.Quest:
        if (this.#createQuest(fields)) this.close();
        break;
      case EditorDialogKind.Relation:
        const anchor = this.data.anchorId ? this.graphService.getQuestById(this.data.anchorId) : undefined;
        const root = this.graphService.graph();
        if (!anchor || !root) break;
        const relation = this.#anchorIsRoot() ? 'previous' : this.relation();
        if (this.#createQuest({
          ...fields,
          parent: relation === 'previous' ? anchor : root,
          child: relation === 'next' ? anchor : undefined,
        })) this.close();
        break;
      case EditorDialogKind.Edit:
        if (!this.data.id) break;
        this.graphService.updateQuest(this.data.id, fields);
        this.close();
        break;
    }
  }

  // Поля квеста из формы
  #questFields(): CreateQuestData {
    return {
      name: this.storylineForm.name().value(),
      description: this.storylineForm.description().value(),
      priority: this.priority(),
      required_skills: this.#required_skills(),
      streak: this.#streakData(),
      rewards: this.#rewardData(),
      pos_x: this.data.pos_x,
      pos_y: this.data.pos_y,
    };
  }

  // Серия, если чекбокс включён
  #streakData(): QuestStreakData | null {
    const exercise_id = this.exercise_id();
    if (!this.streakOn() || !exercise_id) return null;
    return {
      exercise_id,
      duration_days: this.duration_days(),
      must_be_done_per_day: this.perDay(),
      must_be_done_count: this.successDays(),
      started_at_timestamp: this.streakStartedAt,
    };
  }

  // Награды, если чекбокс включён
  #rewardData(): QuestRewardData[] | null {
    if (!this.rewardOn()) return null;
    return this.rewardDrafts().map((reward) => {
      if (reward.kind === 'custom') {
        return {
          id: reward.id,
          name: reward.name.trim(),
          description: reward.description.trim(),
          is_exp: false,
          is_taken: reward.is_taken || undefined,
        };
      }
      const skills = reward.skills.flatMap((row) => {
        const name = row.skill_id ? this.skills().find((skill) => skill.id === row.skill_id)?.name : undefined;
        if (!row.skill_id || !name || !positiveInt(row.experience)) return [];
        return [{ skill_id: row.skill_id, experience: roundExp(row.experience), name }];
      });
      const copy = this.graphService.expRewardCopy(skills);
      return {
        id: reward.id,
        name: copy.name,
        description: copy.description,
        is_exp: true,
        is_taken: reward.is_taken || undefined,
        skills: skills.map(({ skill_id, experience }) => ({ skill_id, experience })),
      };
    });
  }

  // Навыки для сохранения
  #required_skills(): QuestRequiredSkill[] {
    if (!this.requireSkill()) return [];
    return this.skillDrafts()
      .filter((row): row is SkillDraft & { skill_id: string } => !!row.skill_id && Number.isInteger(row.level) && row.level >= 1)
      .map((row) => ({ skill_id: row.skill_id, level: row.level }));
  }

  #createQuest(data: CreateQuestData, isNewGraph = false): boolean {
    const error = this.graphService.createQuest(data, isNewGraph);
    if (!error) return true;

    this.dialogService.openWarningDialog({
      title: 'Нельзя соединить',
      message: error,
    });
    return false;
  }

  #initialRelation(): QuestRelation {
    if (this.#anchorIsRoot()) return 'previous';
    return this.data.relation ?? 'next';
  }

  #anchorIsRoot(): boolean {
    const anchor = this.data.anchorId ? this.graphService.getQuestById(this.data.anchorId) : undefined;
    const root = this.graphService.graph();
    return !!anchor && !!root && (anchor.is_root || anchor.id === root.id);
  }
}
