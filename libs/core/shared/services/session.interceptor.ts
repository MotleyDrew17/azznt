import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, finalize, Observable, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { RestApiService } from './rest-api.service';

const RETRY = new HttpContextToken<boolean>(() => false);

let refresh$: Observable<void> | null = null;

function isSessionCall(url: string): boolean {
  return url.includes('/token/') || url.includes('/users/logout/') || url.includes('/users/register/');
}

// 401 на обычном запросе: один refresh на всех, потом повтор. Вход и сам refresh сюда не попадают.
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const api = inject(RestApiService);
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      if (req.context.get(RETRY) || isSessionCall(req.url)) {
        return throwError(() => error);
      }
      if (!refresh$) {
        refresh$ = api.refresh().pipe(
          finalize(() => {
            refresh$ = null;
          }),
          shareReplay({ bufferSize: 1, refCount: true }),
        );
      }
      const retry = req.clone({ context: req.context.set(RETRY, true) });
      return refresh$.pipe(
        switchMap(() => next(retry)),
        catchError((refreshError: unknown) => {
          if (refreshError instanceof HttpErrorResponse && refreshError.status === 401) {
            auth.drop();
          }
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};
