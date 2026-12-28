import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { tap } from 'rxjs';
import { Router } from '@angular/router';
import {Quest, QUEST_CYCLE_ERROR, Reward, Streak} from '../classes/quest.class';
import { CreateQuestData, parseQuestSnapshots, QuestFields, QuestRequiredSkill, QuestRewardData, QuestSnapshot, QuestStreakData, serverQuestToSnapshot } from '../models/quest.model';
import { Exercise, roundExp, Skill } from '../classes/skill.class';
import { UserService } from './user.service';
import { SkillService } from './skill.service';
import { RestApiService } from './rest-api.service';
import { parseUserFile } from '../models/user.model';
import { hasCycle } from './graph.utils';

@Injectable({
  providedIn: 'root'
})
export class GraphService {
  #questsMap: Record<string, Quest> = {};
  #graph: Quest | undefined;
  #z_index = 1;
  graph = signal<Quest | undefined>(undefined);
  readonly listVersion = signal(0);
  selectedQuestId = signal<string | null>(null);
  // Запрос центрировать карту на квесте. tick нужен, чтобы повторный выбор того же квеста тоже сдвигал карту.
  readonly focusRequest = signal<{ id: string; tick: number } | null>(null);
  #focusTick = 0;
  #storylineId?: string;
  private user = inject(UserService);
  private skillService = inject(SkillService);
  private api = inject(RestApiService);
  private router = inject(Router);

  constructor() {
    if (!this.skillService.skills().length) this.skillService.loadSkills();
    effect(() => {
      this.skillService.now();
      this.skillService.exerciseDone();
      untracked(() => this.syncStreaks());
    });
  }

  get questsList(): Quest[]{
    return Object.values(this.#questsMap);
  }

  getQuestById(id: string): Quest | undefined{
    return this.#questsMap[id];
  }

  selectQuest(id: string | null): void {
    this.selectedQuestId.set(id);
  }

  // Выбрать квест и попросить карту встать на него
  focusQuest(id: string): void {
    this.selectQuest(id);
    this.focusRequest.set({ id, tick: ++this.#focusTick });
  }

  createQuest(data: CreateQuestData, isNewGraph: boolean = false): string | null {
    const quest = new Quest();
    quest.name = data.name;
    quest.description = data.description;
    if (data.priority !== undefined) quest.priority = data.priority;
    this.#applyRequiredSkills(quest, data.required_skills);
    this.#applyStreak(quest, data.streak);
    this.#applyRewards(quest, data.rewards);
    if (data.pos_x !== undefined) quest.pos_x = data.pos_x;
    if (data.pos_y !== undefined) quest.pos_y = data.pos_y;
    const cyclicBefore = hasCycle(this.questsList);
    if (data.child) {
      const error = quest.addChild(data.child);
      if (error) return error;
    }

    if (data.parent) {
      const error = quest.addParent(data.parent);
      if (error) {
        if (data.child) quest.removeChild(data.child.id);
        return error;
      }
    }
    if (!cyclicBefore && hasCycle([quest, ...this.questsList])) {
      if (data.parent) quest.removeParent(data.parent.id);
      if (data.child) quest.removeChild(data.child.id);
      return QUEST_CYCLE_ERROR;
    }
    if (data.parent) quest.removeParent(data.parent.id);
    if (data.child) quest.removeChild(data.child.id);
    this.#sendCreated(data, isNewGraph);
    return null;
  }

  // Сохранить квест на сервере и заменить поле ответом
  #sendCreated(data: CreateQuestData, isNewGraph: boolean): void {
    this.api.createQuest({
      name: data.name,
      description: data.description,
      priority: data.priority,
      required_skills: data.required_skills,
      streak: data.streak,
      rewards: data.rewards,
      pos_x: data.pos_x,
      pos_y: data.pos_y,
      parent_id: data.parent?.id,
      child_id: data.child?.id,
      is_root: isNewGraph,
      root_id: isNewGraph ? undefined : this.#storylineId,
    }).subscribe({
      next: (body) => {
        this.#loadQuests((body.quests ?? []).map(serverQuestToSnapshot));
        if (!isNewGraph) return;
        const root = this.questsList.find((quest) => quest.is_root);
        if (!root) return;
        this.#storylineId = root.id;
        void this.router.navigate(['/quest-tree'], {
          queryParams: { root: root.id },
          replaceUrl: true,
        });
      },
      error: (error) => console.log('create quest', error),
    });
  }

  // Записать координаты, которые вернул сервер
  moveQuest(id: string, pos_x: number, pos_y: number) {
    return this.api.moveQuest({ id, pos_x, pos_y }).pipe(
      tap((body) => {
        const quest = this.#questsMap[id];
        if (!quest) return;
        quest.pos_x = body.pos_x;
        quest.pos_y = body.pos_y;
        this.listVersion.update((version) => version + 1);
      }),
    );
  }

  // Отметить квест выполненным
  completeQuest(id: string): void {
    const quest = this.#questsMap[id];
    if (!quest || quest.streak || quest.is_completed || !quest.isAvailable) return;
    quest.complete(true);
    this.listVersion.update((version) => version + 1);
    this.saveGraphToStorage();
  }

  // Начать серию
  startStreak(id: string): void {
    const quest = this.#questsMap[id];
    if (!quest?.streak || quest.isStreakStarted || !quest.isAvailable) return;
    quest.streak.started_at_timestamp = Date.now();
    this.listVersion.update((version) => version + 1);
    this.saveGraphToStorage();
    this.syncStreaks();
  }

  // Повторить серию после успеха или провала
  repeatStreak(id: string): void {
    const quest = this.#questsMap[id];
    if (!quest?.streak || !quest.isStreakSettled) return;
    quest.clearStreakResult();
    quest.streak.started_at_timestamp = Date.now();
    this.listVersion.update((version) => version + 1);
    this.saveGraphToStorage();
    this.syncStreaks();
  }

  // Закрыть серии, которые уже набраны или просрочены
  syncStreaks(): void {
    let changed = false;
    for (const quest of this.questsList) {
      if (quest.syncStreak()) changed = true;
    }
    if (!changed) return;
    this.listVersion.update((version) => version + 1);
    this.saveGraphToStorage();
  }

  // Забрать награду выполненного квеста
  takeReward(questId: string, rewardId: string): void {
    const quest = this.#questsMap[questId];
    const reward = quest?.rewards.find((item) => item.id === rewardId);
    if (!quest?.rewardClaimable || !reward || reward.is_taken) return;
    const finish = () => {
      reward.is_taken = true;
      this.listVersion.update((version) => version + 1);
    };
    const gains = reward.is_exp
      ? (reward.skills ?? []).map((item) => ({ skill_id: item.skill.id, experience: item.experience }))
      : [];
    if (!gains.length) {
      finish();
      return;
    }
    this.skillService.grantExperience(gains, finish);
  }

  // Снять выполнение квеста
  resetCompletedQuest(id: string): void {
    const quest = this.#questsMap[id];
    if (!quest || !quest.is_completed) return;
    quest.uncomplete();
    this.listVersion.update((version) => version + 1);
    this.saveGraphToStorage();
  }

  updateQuest(id: string, data: QuestFields & { pos_x?: number; pos_y?: number }): void {
    if (!this.#questsMap[id]) return;
    this.api.updateQuest({
      id,
      name: data.name,
      description: data.description,
      priority: data.priority,
      required_skills: data.required_skills,
      streak: data.streak,
      rewards: data.rewards,
      pos_x: data.pos_x,
      pos_y: data.pos_y,
    }).subscribe({
      next: (body) => this.#loadQuests((body.quests ?? []).map(serverQuestToSnapshot)),
      error: (error) => console.log('update quest', error),
    });
  }

  linkQuests(child_id: string, parent_id: string): string | null {
    const child = this.#questsMap[child_id];
    const parent = this.#questsMap[parent_id];
    if (!child || !parent || child.getParentById(parent_id)) return null;

    const cyclicBefore = hasCycle(this.questsList);
    const error = child.addParent(parent);
    if (error) return error;
    if (!cyclicBefore && hasCycle(this.questsList)) {
      child.removeParent(parent.id);
      return QUEST_CYCLE_ERROR;
    }

    child.removeParent(parent.id);
    this.api.linkQuests({ child_id, parent_id }).subscribe({
      next: (body) => this.#loadQuests((body.quests ?? []).map(serverQuestToSnapshot)),
      error: (error) => console.log('link quest', error),
    });
    return null;
  }

  removeQuest(id: string): void {
    const quest = this.#questsMap[id];
    const root = this.#graph;
    if (!quest || !root || quest.is_root || quest.id === root.id) return;

    this.api.deleteQuest(id).subscribe({
      next: (body) => {
        this.#loadQuests((body.quests ?? []).map(serverQuestToSnapshot));
      },
      error: (error) => console.log('delete quest', error),
    });
  }

  createEmptyQuest(){
    if(!this.#graph) return
    const quest = new Quest();
    this.#questsMap[quest.id] = quest;
    return quest;
  }

  copyQuest(quest: Quest){
    const copy = new Quest();
    copy.name = quest.name;
    copy.description = quest.description;
    copy.priority = quest.priority;
    copy.required_skills = quest.required_skills.map((item) => ({ skill: item.skill, level: item.level }));
    this.#questsMap[copy.id] = copy;
    return copy;
  }

  // Открыть проект: квесты этого корня, вместе с ним самим
  openStoryline(id: string): void {
    const switching = this.#storylineId !== id;
    this.#storylineId = id;
    if (switching) this.#loadQuests([]);
    this.api.quests(id).subscribe({
      next: (body) => {
        if (this.#storylineId !== id) return;
        this.#loadQuests((body.quests ?? []).map(serverQuestToSnapshot));
      },
      error: (error) => console.log('quests', error),
    });
  }

  // Открыть редактор без проекта
  openEmpty(): void {
    this.#storylineId = undefined;
    this.#loadQuests([]);
  }

  // Снять открытый проект, если удалили именно его
  removeStoryline(id: string): void {
    if (this.#storylineId !== id) return;
    this.#storylineId = undefined;
    this.#loadQuests([]);
  }

  // Квесты хранятся на сервере
  saveGraphToStorage() {}

  graphFileName(): string {
    return 'user.gm';
  }

  toGraphFile(): string {
    return this.user.toFile();
  }

  // Загрузить файл пользователя. Старый файл квестов добавляется отдельным проектом
  loadGraphFile(text: string): string | null {
    const file = parseUserFile(text);
    if (file) {
      this.user.replace(file);
      this.skillService.loadSkills();
      this.#storylineId = undefined;
      this.#restoreActive();
      return null;
    }
    const quests = parseQuestSnapshots(text);
    if (!quests) return 'Файл не похож на сохранение.';
    this.#storylineId = crypto.randomUUID();
    this.#loadQuests(quests);
    this.saveGraphToStorage();
    return null;
  }

  // Вернуть активный проект после загрузки
  #restoreActive(): void {
    const id = this.user.activeId;
    const storyline = id ? this.user.storylines().find((item) => item.id === id) : undefined;
    if (!storyline) {
      this.#storylineId = undefined;
      this.#loadQuests([]);
      return;
    }
    this.#storylineId = storyline.id;
    this.#loadQuests(storyline.quests);
  }

  // Поставить квесты на поле
  #loadQuests(snapshot: QuestSnapshot[]): void {
    const selected = this.selectedQuestId();
    this.#questsMap = {};
    this.selectedQuestId.set(null);
    this.focusRequest.set(null);
    if (snapshot.length === 0) {
      this.#graph = undefined;
      this.graph.set(undefined);
      this.#z_index = 1;
      this.listVersion.update((version) => version + 1);
      return;
    }
    this.extractGraphFromSnapshot(snapshot);
    this.syncStreaks();
    const root = this.questsList.find((quest) => quest.is_root) ?? this.questsList[0];
    this.#graph = root;
    this.graph.set(root);
    const maxZ = this.questsList.reduce((max, quest) => Math.max(max, quest.z_index), 0);
    this.#z_index = maxZ + 1;
    if (selected && this.#questsMap[selected]) this.selectedQuestId.set(selected);
    this.listVersion.update((version) => version + 1);
  }

  createGraphSnapshot(): QuestSnapshot[] {
   return this.questsList.map(quest => quest.toSnapshot());
  }

  #applyRequiredSkills(quest: Quest, required: QuestRequiredSkill[] | null | undefined): void {
    quest.required_skills = this.#resolveRequiredSkills(required ?? []);
  }

  // Название и описание награды опытом
  expRewardCopy(items: { name: string; experience: number }[]): { name: string; description: string } {
    const lines = items.map((item) => `+${roundExp(item.experience)} опыта за навык «${item.name}»`);
    return {
      name: lines.join(', '),
      description: `${lines.join('. ')}.`,
    };
  }

  // Награды квеста: своя или опыт навыков
  #applyRewards(quest: Quest, data: QuestRewardData[] | null | undefined): void {
    if (!data?.length) {
      quest.rewards = [];
      return;
    }
    quest.rewards = data.flatMap((item): Reward[] => {
      if (!item.is_exp) {
        return [{
          id: item.id,
          name: item.name,
          description: item.description,
          is_exp: false,
          is_taken: !!item.is_taken,
        }];
      }
      const skills = (item.skills ?? []).flatMap((row) => {
        const skill = this.skillService.skills().find((entry) => entry.id === row.skill_id);
        return skill ? [{ skill, experience: row.experience }] : [];
      });
      if (!skills.length) return [];
      const copy = this.expRewardCopy(skills.map((row) => ({ name: row.skill.name, experience: row.experience })));
      return [{
        id: item.id,
        name: copy.name,
        description: copy.description,
        is_exp: true,
        is_taken: !!item.is_taken,
        skills,
      }];
    });
  }

  // Серия выполнений упражнения на квесте
  #applyStreak(quest: Quest, data: QuestStreakData | null | undefined, keepResult = false): void {
    if (!data) {
      quest.streak = null;
      if (!keepResult) quest.clearStreakResult();
      return;
    }
    const exercise = this.#findExercise(data.exercise_id);
    if (!exercise) {
      quest.streak = null;
      if (!keepResult) quest.clearStreakResult();
      return;
    }
    const started_at_timestamp = data.started_at_timestamp ?? 0;
    const previous = quest.streak;
    const same = !!previous
      && previous.exercise?.id === exercise.id
      && previous.started_at_timestamp === started_at_timestamp
      && previous.duration_days === data.duration_days
      && previous.must_be_done_per_day === data.must_be_done_per_day
      && previous.must_be_done_count === data.must_be_done_count;
    quest.streak = new Streak(
      exercise,
      started_at_timestamp,
      data.duration_days,
      data.must_be_done_count,
      data.must_be_done_per_day,
    );
    if (!keepResult && !same) quest.clearStreakResult();
  }

  #findExercise(id: string): Exercise | undefined {
    for (const skill of this.skillService.skills()) {
      const exercise = skill.getExercise(id);
      if (exercise) return exercise;
    }
    return undefined;
  }

  #resolveRequiredSkills(required: QuestRequiredSkill[]): { skill: Skill; level: number }[] {
    return required.flatMap((item) => {
      const skill = this.skillService.skills().find((entry) => entry.id === item.skill_id);
      return skill ? [{ skill, level: item.level }] : [];
    });
  }

  extractGraphFromSnapshot(snapshot: QuestSnapshot[]): Quest {
    snapshot.forEach(snapshot => {
      const quest = new Quest();
      quest.id = snapshot.id;
      quest.name = snapshot.name;
      quest.description = snapshot.description;
      quest.pos_x = snapshot.pos_x;
      quest.pos_y = snapshot.pos_y;
      quest.z_index = snapshot.z_index;
      quest.layer = snapshot.layer;
      quest.is_root = snapshot.is_root;
      if (snapshot.priority !== undefined) quest.priority = snapshot.priority;
      if (snapshot.is_completed) quest.complete();
      const required = snapshot.required_skills ?? (snapshot.required_skill ? [snapshot.required_skill] : []);
      quest.required_skills = this.#resolveRequiredSkills(required);
      this.#applyStreak(quest, snapshot.streak, true);
      this.#applyRewards(quest, snapshot.rewards);
      if (snapshot.streak_failed) quest.streak_failed = true;
      this.#questsMap[quest.id] = quest;
    });
    snapshot.forEach(snapshot => {
      const quest = this.#questsMap[snapshot.id];
      if(quest){
        quest.parents = snapshot.parents?.map(parent_id => this.#questsMap[parent_id]) || [];
        quest.children = snapshot.children?.map(child_id => this.#questsMap[child_id]) || [];
      }
    });
    return this.#questsMap[snapshot[0].id];
  }

}
