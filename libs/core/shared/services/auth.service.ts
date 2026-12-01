import { inject, Injectable, signal } from '@angular/core';
import { AuthUser } from '../models/user.model';
import { StorageService } from './storage.service';

const AUTH_KEY = 'auth-user';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private storage = inject(StorageService);

  readonly user = signal<AuthUser | null>(this.#read());

  isAuthorized(): boolean {
    return this.user() !== null;
  }

  // Запомнить пользователя после регистрации
  signIn(user: AuthUser): void {
    this.user.set(user);
    this.storage.local.set(AUTH_KEY, user);
  }

  #read(): AuthUser | null {
    const stored = this.storage.local.get<AuthUser>(AUTH_KEY);
    if (!stored || typeof stored !== 'object') return null;
    if (typeof stored.id !== 'number' || typeof stored.username !== 'string' || typeof stored.email !== 'string') return null;
    if (!stored.username || !stored.email) return null;
    return { id: stored.id, username: stored.username, email: stored.email };
  }
}
