import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { email, form, FormField, minLength, required, validate } from '@angular/forms/signals';
import { ButtonComponent } from '../../../core/shared/components/button/button.component';
import { ClearInputDirective } from '../../../core/shared/directives/clear-input.directive';
import { ControlIconDirective } from '../../../core/shared/directives/control-icon.directive';
import { RestApiService } from '../../../core/shared/services/rest-api.service';
import { StorageService } from '../../../core/shared/services/storage.service';

const PASSWORD = 'Password1';
const INDEX_KEY = 'register-test-index';

@Component({
  selector: 'gm-register-test',
  imports: [FormField, ButtonComponent, ClearInputDirective, ControlIconDirective],
  templateUrl: './register-test.component.html',
  styleUrl: './register-test.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterTestComponent {
  private api = inject(RestApiService);
  private storage = inject(StorageService);
  private destroyRef = inject(DestroyRef);

  readonly pending = signal(false);
  readonly result = signal('');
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

    required(path.email, { message: 'Почта обязательна' });
    email(path.email, { message: 'Некорректный адрес почты' });

    required(path.password, { message: 'Пароль обязателен' });
    validate(path.password, ({ value }) => {
      const password = value();
      if (!password || password.trim()) return;
      return { kind: 'blank', message: 'Пароль обязателен' };
    });
    minLength(path.password, 8, { message: 'Минимум 8 символов' });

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

  // Следующий тестовый логин и почта
  fill(): void {
    const index = this.#nextIndex();
    const name = `test_user${index}`;
    this.registerModel.set({
      username: name,
      email: `${name}@test.com`,
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });
  }

  // Регистрация на локальном сервере
  submit(event: Event): void {
    event.preventDefault();
    this.registerForm().markAsTouched();
    if (this.registerForm().invalid() || this.pending()) return;
    const value = this.registerForm().value();
    this.pending.set(true);
    this.result.set('');
    this.api.register({
      username: value.username.trim(),
      password: value.password,
      email: value.email.trim(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.pending.set(false);
        this.result.set(this.#response(response));
      },
      error: (error: unknown) => {
        this.pending.set(false);
        this.result.set(this.#message(error));
      },
    });
  }

  #nextIndex(): number {
    const stored = this.storage.local.get<number>(INDEX_KEY);
    const index = typeof stored === 'number' && stored >= 1 ? stored : 1;
    this.storage.local.set(INDEX_KEY, index + 1);
    return index;
  }

  #response(response: HttpResponse<string>): string {
    const body = response.body?.trim() ?? '';
    return [`${response.status} ${response.statusText}`.trim(), body].filter(Boolean).join('\n');
  }

  #message(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'Не удалось отправить запрос';
    const body = typeof error.error === 'string' ? error.error.trim() : '';
    const status = error.status ? `${error.status}` : 'Сеть';
    return [status, error.statusText, body].filter(Boolean).join('\n');
  }
}
