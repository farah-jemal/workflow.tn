import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { TodoService } from '../services/todo.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (typeof window === 'undefined') {
    return next(req);
  }

  const injector = inject(Injector);
  const token = localStorage.getItem('token');
  const isProtectedRequest =
    req.url.includes('/todos') ||
    req.url.includes('/notifications') ||
    req.url.includes('/auth/me') ||
    req.url.includes('/auth/logout');

  const outgoing =
    token && isProtectedRequest
      ? req.clone({
          setHeaders: {
            'x-auth-token': token,
          },
        })
      : req;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && isProtectedRequest && !req.url.includes('/auth/logout')) {
        injector.get(TodoService).syncCounts([]);
        injector.get(AuthService).clearSessionAndRedirect();
      }
      return throwError(() => error);
    })
  );
};
