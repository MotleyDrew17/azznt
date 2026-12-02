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

  // Запомнить вошедшего пользователя
  signIn(user: AuthUser): void {
    this.user.set(user);
    this.storage.local.set(AUTH_KEY, user);
  }

  #read(): AuthUser | null {
    const stored = this.storage.local.get<AuthUser>(AUTH_KEY);
    if (!stored || typeof stored !== 'object') return null;
    if (typeof stored.username !== 'string' || !stored.username) return null;
    return { username: stored.username };
  }
}
