import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { form, FormField, minLength, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { ButtonComponent } from '../../../core/shared/components/button/button.component';
import { ClearInputDirective } from '../../../core/shared/directives/clear-input.directive';
import { ControlIconDirective } from '../../../core/shared/directives/control-icon.directive';
import { AuthService } from '../../../core/shared/services/auth.service';
import { RestApiService } from '../../../core/shared/services/rest-api.service';

@Component({
  selector: 'gm-auth',
  imports: [FormField, RouterLink, ButtonComponent, ClearInputDirective, ControlIconDirective],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthComponent {
  private api = inject(RestApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly pending = signal(false);
  readonly error = signal('');
  readonly passwordShown = signal(false);
  readonly authModel = signal({
    login: '',
    password: '',
  });

  readonly authForm = form(this.authModel, (path) => {
    required(path.login, { message: 'Логин обязателен' });
    validate(path.login, ({ value }) => {
      const login = value();
      if (!login || login.trim()) return;
      return { kind: 'blank', message: 'Логин обязателен' };
    });
    minLength(path.login, 3, { message: 'Минимум 3 символа' });

    required(path.password, { message: 'Пароль обязателен' });
  });

  // Показать или скрыть пароль
  showPassword(): void {
    this.passwordShown.update((shown) => !shown);
  }

  // Вход на локальном сервере
  submit(event: Event): void {
    event.preventDefault();
    this.authForm().markAsTouched();
    this.error.set('');
    if (this.authForm().invalid() || this.pending()) return;
    const value = this.authForm().value();
    const username = value.login.trim();
    this.pending.set(true);
    this.api.login({
      username,
      password: value.password,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.pending.set(false);
        this.auth.signIn({ username });
        void this.router.navigateByUrl('/storylines');
      },
      error: (error: unknown) => {
        this.pending.set(false);
        this.error.set(this.#message(error));
      },
    });
  }

  #message(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'Не удалось отправить запрос';
    const body = typeof error.error === 'string' ? error.error.trim() : '';
    const parsed = this.#readError(body);
    if (parsed) return parsed;
    if (!error.status) return 'Сервер недоступен';
    return 'Не удалось войти';
  }

  #readError(body: string): string {
    if (!body) return '';
    try {
      const data = JSON.parse(body) as Record<string, unknown>;
      if (typeof data['detail'] === 'string') return data['detail'];
      if (typeof data['error'] === 'string') return data['error'];
      const lines: string[] = [];
      for (const value of Object.values(data)) {
        if (typeof value === 'string') lines.push(value);
        else if (Array.isArray(value)) lines.push(value.filter((item) => typeof item === 'string').join(' '));
      }
      return lines.filter(Boolean).join('\n');
    } catch {
      return body;
    }
  }
}
