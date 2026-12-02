import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonComponent } from '../../../core/shared/components/button/button.component';
import { RestApiService } from '../../../core/shared/services/rest-api.service';

@Component({
  selector: 'gm-register-test',
  imports: [ButtonComponent],
  templateUrl: './register-test.component.html',
  styleUrl: './register-test.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterTestComponent {
  private api = inject(RestApiService);
  private destroyRef = inject(DestroyRef);

  readonly pending = signal(false);
  readonly result = signal('');

  // Тестовый набор квестов
  load(): void {
    if (this.pending()) return;
    this.pending.set(true);
    this.result.set('');
    this.api.quests().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
