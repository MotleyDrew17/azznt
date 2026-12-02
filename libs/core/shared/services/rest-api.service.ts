import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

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

  // Список квестов
  quests(): Observable<HttpResponse<string>> {
    return this.http.get(`${SERVER_URL}/quests/quests/`, {
      observe: 'response',
      responseType: 'text',
      withCredentials: true,
    });
  }
}
