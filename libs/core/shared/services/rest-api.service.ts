import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

const SERVER_URL = 'http://127.0.0.1:8000';

@Injectable({
  providedIn: 'root',
})
export class RestApiService {
  private http = inject(HttpClient);

  // Запрос к локальному серверу
  ping(): Observable<HttpResponse<string>> {
    return this.http.get(SERVER_URL, {
      observe: 'response',
      responseType: 'text',
    });
  }
}
