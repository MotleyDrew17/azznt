import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { QuestFields, ServerQuest } from '../models/quest.model';
import { CreateExerciseData, CreateSkillData, SkillSnapshot } from '../models/skill.model';

const SERVER_URL = 'http://127.0.0.1:8000';

@Injectable({
  providedIn: 'root',
})
export class RestApiService {
  private http = inject(HttpClient);

  // Регистрация на локальном сервере
  register(body: { username: string; password: string; email: string }): Observable<HttpResponse<string>> {
    return this.http.post(`${SERVER_URL}/users/register/`, body, {
      observe: 'response',
      responseType: 'text',
    });
  }

  // Вход: сервер кладёт сессию в куки
  login(body: { username: string; password: string }): Observable<HttpResponse<string>> {
    return this.http.post(`${SERVER_URL}/token/`, body, {
      observe: 'response',
      responseType: 'text',
      withCredentials: true,
    });
  }

  // Продлить сессию: сервер читает refresh-куку и кладёт новую пару
  refresh(): Observable<void> {
    return this.http.post(`${SERVER_URL}/token/refresh/`, {}, {
      withCredentials: true,
    }).pipe(map(() => undefined));
  }

  // Выход: сервер снимает куки
  logout(): Observable<{ left: boolean }> {
    return this.http.post<{ left: boolean }>(`${SERVER_URL}/users/logout/`, {}, {
      withCredentials: true,
    });
  }

  // Сессия по кукам, без сохранения на сервере
  verify(): Observable<{ verified: boolean }> {
    return this.http.get<{ verified: boolean }>(`${SERVER_URL}/users/verify/`, {
      withCredentials: true,
    });
  }

  // Корневые квесты, по одному на проект
  rootQuests(): Observable<{ quests: { id: number; name: string }[] }> {
    return this.http.get<{ quests: { id: number; name: string }[] }>(`${SERVER_URL}/quests/quests/roots`, {
      withCredentials: true,
    });
  }

  // Удалить проект вместе с его квестами
  deleteRoot(rootId: string): Observable<unknown> {
    return this.http.delete(`${SERVER_URL}/quests/quests/roots`, {
      params: { root_id: rootId },
      withCredentials: true,
    });
  }

  // Квесты одного проекта, включая корень
  quests(rootId: string): Observable<{ quests: ServerQuest[] }> {
    return this.http.post<{ quests: ServerQuest[] }>(`${SERVER_URL}/quests/quests/`, {
      root_id: rootId,
    }, {
      withCredentials: true,
    });
  }

  // Создание квеста
  createQuest(body: QuestFields & {
    pos_x?: number;
    pos_y?: number;
    parent_id?: string;
    child_id?: string;
    is_root?: boolean;
    root_id?: string;
  }): Observable<{ quests: ServerQuest[] }> {
    return this.http.post<{ quests: ServerQuest[] }>(`${SERVER_URL}/quests/quests/create`, body, {
      withCredentials: true,
    });
  }

  // Правка квеста из диалога
  updateQuest(body: QuestFields & {
    id: string;
    pos_x?: number;
    pos_y?: number;
  }): Observable<{ quests: ServerQuest[] }> {
    return this.http.put<{ quests: ServerQuest[] }>(`${SERVER_URL}/quests/quests/update`, body, {
      withCredentials: true,
    });
  }

  // Удалить квест и вернуть проект после пересборки связей
  deleteQuest(id: string): Observable<{ quests: ServerQuest[] }> {
    return this.http.delete<{ quests: ServerQuest[] }>(`${SERVER_URL}/quests/quests/delete`, {
      body: { id },
      withCredentials: true,
    });
  }

  // Связать квест с родителем
  linkQuests(body: { child_id: string; parent_id: string }): Observable<{ quests: ServerQuest[] }> {
    return this.http.post<{ quests: ServerQuest[] }>(`${SERVER_URL}/quests/quests/link`, body, {
      withCredentials: true,
    });
  }

  skills(): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.get<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/`, {
      withCredentials: true,
    });
  }

  createSkill(data: CreateSkillData): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.post<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/create`, {
      name: data.name,
      description: data.description,
      base_exp: data.requiredExp,
      coefficient: data.expIncreasePercent,
      decay_enabled: data.decayEnabled,
      inactivity_days: data.inactivityDays ?? 0,
      loss_per_interval: data.lostExp ?? 0,
    }, { withCredentials: true });
  }

  updateSkill(id: string, data: CreateSkillData): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.put<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/update`, {
      id,
      name: data.name,
      description: data.description,
      base_exp: data.requiredExp,
      coefficient: data.expIncreasePercent,
      decay_enabled: data.decayEnabled,
      inactivity_days: data.inactivityDays ?? 0,
      loss_per_interval: data.lostExp ?? 0,
    }, { withCredentials: true });
  }

  deleteSkill(id: string): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.delete<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/delete`, {
      body: { id },
      withCredentials: true,
    });
  }

  addLayer(skill_id: string, level_score: number): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.post<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/layer`, {
      skill_id,
      level_score,
    }, { withCredentials: true });
  }

  removeLayer(skill_id: string, level_score: number): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.delete<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/layer/delete`, {
      body: { skill_id, level_score },
      withCredentials: true,
    });
  }

  createExercise(skill_id: string, level_score: number, data: CreateExerciseData): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.post<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/exercise`, {
      skill_id,
      level_score,
      name: data.name,
      description: data.description,
      experience: data.experience,
      max_level: data.max_level,
      is_freezing_decay: data.is_freezing_decay,
    }, { withCredentials: true });
  }

  updateExercise(skill_id: string, exercise_id: string, data: CreateExerciseData): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.put<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/exercise/update`, {
      skill_id,
      exercise_id,
      level_score: data.available_on_level,
      name: data.name,
      description: data.description,
      experience: data.experience,
      max_level: data.max_level,
      is_freezing_decay: data.is_freezing_decay,
    }, { withCredentials: true });
  }

  moveExercise(skill_id: string, exercise_id: string, level_score: number): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.post<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/exercise/move`, {
      skill_id,
      exercise_id,
      level_score,
    }, { withCredentials: true });
  }

  deleteExercise(exercise_id: string): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.delete<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/exercise/delete`, {
      body: { exercise_id },
      withCredentials: true,
    });
  }

  doExercise(body: { skill_id: string; exercise_id: string }): Observable<{ skills: SkillSnapshot[]; gained: number }> {
    return this.http.post<{ skills: SkillSnapshot[]; gained: number }>(`${SERVER_URL}/skills/skills/exercise/do`, body, {
      withCredentials: true,
    });
  }

  grantExperience(gains: { skill_id: string; experience: number }[]): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.post<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/experience`, { gains }, {
      withCredentials: true,
    });
  }

  settleSkills(): Observable<{ skills: SkillSnapshot[] }> {
    return this.http.post<{ skills: SkillSnapshot[] }>(`${SERVER_URL}/skills/skills/settle`, {}, {
      withCredentials: true,
    });
  }

  // Сдвинуть квест
  moveQuest(body: { id: string; pos_x: number; pos_y: number }): Observable<{ id: number; pos_x: number; pos_y: number }> {
    return this.http.put<{ id: number; pos_x: number; pos_y: number }>(`${SERVER_URL}/quests/quests/position`, body, {
      withCredentials: true,
    });
  }
}
