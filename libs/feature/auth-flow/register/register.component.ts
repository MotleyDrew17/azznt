import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { email, form, FormField, minLength, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { ButtonComponent } from '../../../core/shared/components/button/button.component';
import { ClearInputDirective } from '../../../core/shared/directives/clear-input.directive';
import { ControlIconDirective } from '../../../core/shared/directives/control-icon.directive';
import { AuthUser } from '../../../core/shared/models/user.model';
import { AuthService } from '../../../core/shared/services/auth.service';
import { RestApiService } from '../../../core/shared/services/rest-api.service';

@Component({
  selector: 'gm-register',
  imports: [FormField, RouterLink, ButtonComponent, ClearInputDirective, ControlIconDirective],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private api = inject(RestApiService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly pending = signal(false);
  readonly error = signal('');
  readonly passwordShown = signal(false);
  readonly confirmShown = signal(false);
  readonly registerModel = signal({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  readonly registerForm = form(this.registerModel, (path) => {
    required(path.username, { message: 'Имя обязательно' });
    validate(path.username, ({ value }) => {
      const name = value();
      if (!name || name.trim()) return;
      return { kind: 'blank', message: 'Имя обязательно' };
    });
    minLength(path.username, 3, { message: 'Минимум 3 символа' });
    validate(path.username, ({ value }) => {
      const name = value().trim();
      if (!name || name.length < 3) return;
      if (/^[a-zA-Z0-9._]+$/.test(name)) return;
      return { kind: 'charset', message: 'Латиница, цифры, точка и подчёркивание' };
    });

    required(path.email, { message: 'Почта обязательна' });
    email(path.email, { message: 'Некорректный адрес почты' });

    required(path.password, { message: 'Пароль обязателен' });
    validate(path.password, ({ value }) => {
      const password = value();
      if (!password || password.trim()) return;
      return { kind: 'blank', message: 'Пароль обязателен' };
    });
    minLength(path.password, 9, { message: 'Минимум 9 символов' });
    validate(path.password, ({ value }) => {
      const password = value();
      if (!password || password.length < 9) return;
      if (/[A-Z]/.test(password) && /\d/.test(password)) return;
      return { kind: 'weak', message: 'Нужны заглавная буква и цифра' };
    });

    required(path.confirmPassword, { message: 'Повторите пароль' });
    validate(path.confirmPassword, ({ value, valueOf }) => {
      const confirm = value();
      if (!confirm) return;
      if (confirm === valueOf(path.password)) return;
      return { kind: 'mismatch', message: 'Пароли не совпадают' };
    });
  });

  // Показать или скрыть пароль
  showPassword(field: 'password' | 'confirm'): void {
    const shown = field === 'password' ? this.passwordShown : this.confirmShown;
    shown.update((value) => !value);
  }

  // Регистрация на локальном сервере
  submit(event: Event): void {
    event.preventDefault();
    this.registerForm().markAsTouched();
    this.error.set('');
    if (this.registerForm().invalid() || this.pending()) return;
    const value = this.registerForm().value();
    const username = value.username.trim();
    const emailValue = value.email.trim();
    this.pending.set(true);
    this.api.register({
      username,
      password: value.password,
      email: emailValue,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.pending.set(false);
        this.auth.signIn(this.#user(response.body ?? '', username, emailValue));
        void this.router.navigateByUrl('/storylines');
      },
      error: (error: unknown) => {
        this.pending.set(false);
        this.error.set(this.#message(error));
      },
    });
  }

  #user(body: string, username: string, emailValue: string): AuthUser {
    try {
      const data = JSON.parse(body) as { id?: unknown; email?: unknown };
      return {
        id: typeof data.id === 'number' ? data.id : 0,
        username,
        email: typeof data.email === 'string' && data.email ? data.email : emailValue,
      };
    } catch {
      return { id: 0, username, email: emailValue };
    }
  }

  #message(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'Не удалось отправить запрос';
    const body = typeof error.error === 'string' ? error.error.trim() : '';
    const parsed = this.#readError(body);
    if (parsed) return parsed;
    if (!error.status) return 'Сервер недоступен';
    return 'Не удалось зарегистрироваться';
  }

  #readError(body: string): string {
    if (!body) return '';
    try {
      const data = JSON.parse(body) as Record<string, unknown>;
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
