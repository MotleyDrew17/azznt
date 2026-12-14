import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { AuthUser } from '../models/user.model';
import { RestApiService } from './rest-api.service';
import { StorageService } from './storage.service';

const AUTH_KEY = 'auth-user';
const LOGGED_KEY = 'isLogged';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private storage = inject(StorageService);
  private api = inject(RestApiService);
  private router = inject(Router);

  readonly user = signal<AuthUser | null>(this.#read());
  readonly logged = signal(this.storage.local.get<boolean>(LOGGED_KEY) === true);

  // Закрытые страницы только с живой сессией
  isAuthorized(): boolean {
    return this.logged();
  }

  // Запомнить вошедшего пользователя
  signIn(user: AuthUser): void {
    this.user.set(user);
    this.storage.local.set(AUTH_KEY, user);
    this.#allow();
  }

  // Выйти и забыть локальную сессию
  signOut(): Observable<boolean> {
    return this.api.logout().pipe(
      map((body) => body.left === true),
      tap((left) => {
        if (left) this.#forget();
      }),
    );
  }

  // Куки сессии больше не пускают
  drop(): void {
    this.#deny();
    if (!this.router.navigated) return;
    const path = this.router.url.split('?')[0];
    if (path === '/auth' || path.startsWith('/register')) return;
    void this.router.navigateByUrl('/auth');
  }

  // Проверка сессии по кукам при запуске
  verify(): Observable<void> {
    return this.api.verify().pipe(
      map((body) => body.verified),
      catchError(() => of(false)),
      tap((ok) => (ok ? this.#allow() : this.#deny())),
      map(() => undefined),
    );
  }

  #read(): AuthUser | null {
    const stored = this.storage.local.get<AuthUser>(AUTH_KEY);
    if (!stored || typeof stored !== 'object') return null;
    if (typeof stored.username !== 'string' || !stored.username) return null;
    return { username: stored.username };
  }

  // Отметить сессию в хранилище
  #allow(): void {
    this.storage.local.set(LOGGED_KEY, true);
    this.logged.set(true);
  }

  // Убрать признак входа
  #deny(): void {
    this.storage.local.remove(LOGGED_KEY);
    this.logged.set(false);
  }

  // Стереть имя и признак входа
  #forget(): void {
    this.user.set(null);
    this.storage.local.remove(AUTH_KEY);
    this.#deny();
  }
}
