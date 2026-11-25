import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonComponent } from '../../core/shared/components/button/button.component';
import { RestApiService } from '../../core/shared/services/rest-api.service';

@Component({
  selector: 'gm-server-test',
  imports: [ButtonComponent],
  templateUrl: './server-test.component.html',
  styleUrl: './server-test.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerTestComponent {
  private api = inject(RestApiService);
  private destroyRef = inject(DestroyRef);

  readonly pending = signal(false);
  readonly result = signal('');

  // Запрос к локальному серверу
  ping(): void {
    this.pending.set(true);
    this.result.set('');
    this.api.ping().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.pending.set(false);
        const body = response.body?.trim() ?? '';
        this.result.set([`${response.status} ${response.statusText}`.trim(), body].filter(Boolean).join('\n'));
      },
      error: (error: unknown) => {
        this.pending.set(false);
        this.result.set(this.#message(error));
      },
    });
  }

  // Текст ошибки запроса
  #message(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'Не удалось отправить запрос';
    const body = typeof error.error === 'string' ? error.error.trim() : '';
    const status = error.status ? `${error.status}` : 'Сеть';
    return [status, error.statusText, body].filter(Boolean).join('\n');
  }
}
