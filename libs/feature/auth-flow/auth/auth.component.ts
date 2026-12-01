import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { form, FormField, minLength, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { ButtonComponent } from '../../../core/shared/components/button/button.component';
import { ClearInputDirective } from '../../../core/shared/directives/clear-input.directive';
import { ControlIconDirective } from '../../../core/shared/directives/control-icon.directive';

@Component({
  selector: 'gm-auth',
  imports: [FormField, RouterLink, ButtonComponent, ClearInputDirective, ControlIconDirective],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthComponent {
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

  // Проверка полей без запроса на сервер
  submit(event: Event): void {
    event.preventDefault();
    this.authForm().markAsTouched();
  }
}
