import { QuestSnapshot } from "../models/quest.model";
import { createsCycle } from "../services/graph.utils";
import { Exercise, Skill, startOfLocalDay } from "./skill.class";

export const QUEST_CYCLE_ERROR = 'Такая связь замкнёт цикл.';

export enum QuestPriority {
  Common,
  Uncommon,
  Notable,
  Epic,
  Mythic,
  Legendary,
  Main,
}

export const QUEST_PRIORITY_LABEL: Record<QuestPriority, string> = {
  [QuestPriority.Common]: 'Обычный',
  [QuestPriority.Uncommon]: 'Необычный',
  [QuestPriority.Notable]: 'Примечательный',
  [QuestPriority.Epic]: 'Эпический',
  [QuestPriority.Mythic]: 'Мифический',
  [QuestPriority.Legendary]: 'Легендарный',
  [QuestPriority.Main]: 'Главный',
};

export interface StreakDay {
  date_ms: number;
  was_done: boolean;
  must_be_done: number;
  done_count: number;
}

export interface Reward {
  id: string;
  name: string;
  is_exp: boolean;
  description: string;
  skills?: { skill: Skill; experience: number }[];
  is_taken: boolean;
}

export class Streak {
  #id: string = '';
  #exercise: Exercise | null = null;
  #started_at_timestamp: number = 0;
  #duration_days: number = 0;
  #must_be_done_count: number = 0;
  #must_be_done_per_day: number = 1;

  constructor(exercise: Exercise, started_at_timestamp: number, duration_days: number, must_be_done_count?: number, must_be_done_per_day?: number) {
    this.#id = crypto.randomUUID();
    this.#exercise = exercise;
    this.#started_at_timestamp = started_at_timestamp;
    this.#duration_days = duration_days;
    this.#must_be_done_count = must_be_done_count || this.#duration_days;
    this.#must_be_done_per_day = must_be_done_per_day || 1;
  }

  get id(): string {
    return this.#id;
  }

  get exercise(): Exercise | null {
    return this.#exercise;
  }


  set exercise(exercise: Exercise) {
    this.#exercise = exercise;
  }

  get started_at_timestamp(): number {
    return this.#started_at_timestamp;
  }


  set started_at_timestamp(started_at_timestamp: number) {
    this.#started_at_timestamp = started_at_timestamp;
  }

  get duration_days(): number {
    return this.#duration_days;
  }

  get must_be_done_count(): number {
    return this.#must_be_done_count;
  }

  get must_be_done_per_day(): number {
    return this.#must_be_done_per_day;
  }

  set must_be_done_count(must_be_done_count: number) {
    this.#must_be_done_count = must_be_done_count;
  }

  set must_be_done_per_day(must_be_done_per_day: number) {
    this.#must_be_done_per_day = must_be_done_per_day;
  }

  // Дни всего срока, включая ещё не наступившие
  getStreakDays(): StreakDay[] {
    if (!this.#exercise || this.#started_at_timestamp <= 0) return [];
    const today = startOfLocalDay(Date.now());
    const start = startOfLocalDay(this.#started_at_timestamp);
    if (start > today) return [];

    const doneByDay = new Map<number, number>();
    for (const item of this.#exercise.getDoneHistory(start, Date.now())) {
      if (!item.was_done) continue;
      const day = startOfLocalDay(item.date_ms);
      doneByDay.set(day, (doneByDay.get(day) ?? 0) + 1);
    }

    const streakDays: StreakDay[] = [];
    const lastDay = new Date(start);
    lastDay.setDate(lastDay.getDate() + Math.max(this.#duration_days, 1) - 1);
    const end = lastDay.getTime();
    const cursor = new Date(start);
    while (cursor.getTime() <= end) {
      const date_ms = cursor.getTime();
      const done_count = doneByDay.get(date_ms) ?? 0;
      streakDays.push({
        date_ms,
        done_count,
        must_be_done: this.#must_be_done_per_day,
        was_done: done_count >= this.#must_be_done_per_day,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return streakDays;
  }

  isStreakCompleted(): boolean {
    const streakDays = this.getStreakDays();
    const completedDays = streakDays.filter(day => day.was_done).length;
    return completedDays >= this.#must_be_done_count;
  }

  // Срок серии уже прошёл
  isOver(): boolean {
    if (this.#started_at_timestamp <= 0) return false;
    const start = startOfLocalDay(this.#started_at_timestamp);
    const end = new Date(start);
    end.setDate(end.getDate() + Math.max(this.#duration_days, 1) - 1);
    return startOfLocalDay(Date.now()) > end.getTime();
  }

}

export class Quest {
  #id: string = '';
  #children: Quest[] = [];
  #parents: Quest[] = [];
  #pos_x: number = 0;
  #pos_y: number = 0;
  #name: string = '';
  #description: string = '';
  #is_completed: boolean = false;
  #pressedAt?: number;
  #layer: number | null = 0; // null - квест вне графа
  #is_root: boolean = false;
  #z_index: number = 0;
  #required_skills: { skill: Skill; level: number }[] = [];
  #priority: QuestPriority = QuestPriority.Common;
  #streak: Streak | null = null;
  #streak_failed = false;
  #rewards: Reward[] = [];

  get is_root(): boolean{
    return this.#is_root;
  }

  set is_root(is_root: boolean){
    this.#is_root = is_root;
  }

  get parents(): Quest[] {
    return this.#parents;
  }

  set parents(parents: Quest[]){
    this.#parents = parents;
  }

  get children(): Quest[] {
    return this.#children;
  }

  set children(children: Quest[]){
    this.#children = children;
  }

  get id(): string {
    return this.#id;
  }

  set id(id: string){
    this.#id = id;
  }

  get name(){
    return this.#name;
  }

  set name(name: string){
    this.#name = name;
  }

  get description(){
    return this.#description;
  }

  set description(description: string){
    this.#description = description;
  }

  get layer(): number | null{
    return this.#layer;
  }

  set layer(layer: number | null){
    this.#layer = layer;
  }

  get pos_x(): number{
    return this.#pos_x;
  }

  set pos_x(pos_x: number){
    this.#pos_x = pos_x;
  }

  get pos_y(): number{
    return this.#pos_y;
  }

  set pos_y(pos_y: number){
    this.#pos_y = pos_y;
  }

  get z_index(): number{
    return this.#z_index;
  }

  set z_index(z_index: number){
    this.#z_index = z_index;
  }

  get priority(): QuestPriority{
    return this.#priority;
  }

  set priority(priority: QuestPriority){
    this.#priority = priority;
  }

  get streak(): Streak | null{
    return this.#streak;
  }

  set streak(streak: Streak | null){
    this.#streak = streak;
  }

  get required_skills(): { skill: Skill; level: number }[] {
    return this.#required_skills;
  }

  set required_skills(skills: { skill: Skill; level: number }[]) {
    this.#required_skills = skills;
  }

  get rewards(): Reward[] {
    return this.#rewards;
  }

  set rewards(rewards: Reward[]) {
    this.#rewards = rewards;
  }

  addReward(reward: Reward): string | null {
    this.#rewards.push(reward);
    return null;
  }

  removeReward(id: string): boolean {
    const index = this.#rewards.findIndex(reward => reward.id === id);
    if (index === -1) return false;
    this.#rewards.splice(index, 1);
    return true;
  }

  // Забрать награду один раз
  takeReward(id: string): boolean {
    const reward = this.#rewards.find(reward => reward.id === id);
    if (!reward || reward.is_taken) return false;
    reward.is_taken = true;
    if (reward.is_exp) {
      reward.skills?.forEach(skill => {
        skill.skill.addExperience(skill.experience);
      });
    }
    return true;
  }

  get is_completed(): boolean{
    return this.#is_completed;
  }

  // Награду можно забрать после выполнения
  get rewardClaimable(): boolean {
    return this.#streak ? this.isStreakSuccess : this.#is_completed;
  }

  get pressedAt(): number | undefined {
    return this.#pressedAt;
  }

  get streakDays(): StreakDay[] {
    return this.#streak?.getStreakDays() ?? [];
  }

  get isStreakStarted(): boolean {
    return this.#streak ? this.#streak.started_at_timestamp > 0 : false;
  }

  get streak_failed(): boolean {
    return this.#streak_failed;
  }

  set streak_failed(streak_failed: boolean) {
    this.#streak_failed = streak_failed;
  }

  get isStreakSuccess(): boolean {
    return !!this.#streak && this.#is_completed && !this.#streak_failed;
  }

  get isStreakFailed(): boolean {
    return !!this.#streak && this.#streak_failed;
  }

  get isStreakSettled(): boolean {
    return this.isStreakSuccess || this.isStreakFailed;
  }

  // Серия не закрывает путь к следующему квесту
  get opensPath(): boolean {
    return this.#is_completed || this.#streak != null;
  }

  // Успех или провал серии. Оба исхода помечают квест выполненным
  syncStreak(): boolean {
    const streak = this.#streak;
    if (!streak || !this.isStreakStarted || this.isStreakSettled) return false;
    if (streak.isStreakCompleted()) {
      this.complete(true);
      return true;
    }
    if (streak.isOver()) {
      this.#streak_failed = true;
      this.complete(false);
      return true;
    }
    return false;
  }

  // Снять итог серии перед новым заходом
  clearStreakResult(): void {
    this.uncomplete();
    this.#streak_failed = false;
  }

  // Отметить выполненным. mark — только что нажали, стрелка подождёт вмятину
  complete(mark = false){
    this.#is_completed = true;
    if (mark) this.#pressedAt = Date.now();
  }

  /**
   * Квест доступен, если выполнены предыдущие квесты и навыки. Серия путь не закрывает.
   * */
  get isAvailable(){
    const childrenDone = this.#children.every((child) => child.opensPath);
    const skillsReady = this.#required_skills.every((item) => item.skill.score >= item.level);
    return childrenDone && skillsReady;
  }

  getParentById(id: string): Quest | undefined{
    return this.#parents.find((parent) => parent.id === id);
  }

  getChildById(id: string): Quest | undefined{
    return this.#children.find((child) => child.id === id);
  }

  addParent(parent: Quest): string | null {
    if (createsCycle(this, parent)) return QUEST_CYCLE_ERROR;

    this.#addParent(parent);
    parent.#addChild(this);
    return null;
  }

  addChild(child: Quest): string | null {
    if (createsCycle(child, this)) return QUEST_CYCLE_ERROR;

    this.#addChild(child);
    child.#addParent(this);
    return null;
  }

  removeParent(id: string): boolean {
    const parent = this.#detachParent(id);
    if (!parent) return false;

    // parent удаляет у себя this из children — приватным методом!
    parent.#detachChild(this.#id);

    return true;
  }

  removeChild(id: string): boolean {
    const child = this.#detachChild(id);
    if (!child) return false;

    // child удаляет у себя this из parents — приватным методом
    child.#detachParent(this.#id);

    return true;
  }

  // Снять выполнение
  uncomplete(){
    this.#is_completed = false;
    this.#pressedAt = undefined;
  }

  toSnapshot(): QuestSnapshot {
    return {
      id: this.#id,
      name: this.#name,
      description: this.#description,
      parents: this.#parents.map(parent => parent.id),
      children: this.#children.map(child => child.id),
      pos_x: this.#pos_x,
      pos_y: this.#pos_y,
      z_index: this.#z_index,
      layer: this.#layer,
      is_root: this.#is_root,
      is_completed: this.#is_completed || undefined,
      streak_failed: this.#streak_failed || undefined,
      priority: this.#priority,
      required_skills: this.#required_skills.length
        ? this.#required_skills.map((item) => ({ skill_id: item.skill.id, level: item.level }))
        : undefined,
      rewards: this.#rewards.length
        ? this.#rewards.map((reward) => ({
          id: reward.id,
          name: reward.name,
          description: reward.description,
          is_exp: reward.is_exp,
          is_taken: reward.is_taken || undefined,
          skills: reward.skills?.map((item) => ({ skill_id: item.skill.id, experience: item.experience })),
        }))
        : undefined,
      streak: this.#streak?.exercise ? {
        exercise_id: this.#streak.exercise.id,
        started_at_timestamp: this.#streak.started_at_timestamp,
        duration_days: this.#streak.duration_days,
        must_be_done_per_day: this.#streak.must_be_done_per_day,
        must_be_done_count: this.#streak.must_be_done_count,
      } : undefined,
    };
  }

  #addParent(parent: Quest) {
    this.#parents.push(parent);
  }

  #addChild(child: Quest) {
    this.#children.push(child);
  }

  #detachParent(id: string): Quest | undefined {
    const idx = this.#parents.findIndex(p => p.id === id);
    if (idx === -1) return undefined;
    return this.#parents.splice(idx, 1)[0];
  }

  #detachChild(id: string): Quest | undefined {
    const idx = this.#children.findIndex(c => c.id === id);
    if (idx === -1) return undefined;
    return this.#children.splice(idx, 1)[0];
  }

}

