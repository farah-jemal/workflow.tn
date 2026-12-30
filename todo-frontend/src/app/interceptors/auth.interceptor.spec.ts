import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { TodoService } from '../services/todo.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let router: Router;
  let authService: AuthService;
  let todoService: TodoService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    authService = TestBed.inject(AuthService);
    todoService = TestBed.inject(TodoService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('attaches x-auth-token header on protected requests when token exists', () => {
    localStorage.setItem('token', 'sample-secret-token');
    http.get('/todos').subscribe();

    const req = httpMock.expectOne('/todos');
    expect(req.request.headers.get('x-auth-token')).toBe('sample-secret-token');
    req.flush([]);
  });

  it('clears stale session and redirects to /sign-in on 401 from /todos', () => {
    localStorage.setItem('token', 'stale-token');
    localStorage.setItem('user_login', 'user@example.com');
    todoService.totalCountSignal.set(3);
    const navSpy = vi.spyOn(router, 'navigate');

    http.get('/todos').subscribe({
      error: (err) => expect(err.status).toBe(401),
    });

    const req = httpMock.expectOne('/todos');
    req.flush({ message: 'Authentication required' }, { status: 401, statusText: 'Unauthorized' });

    expect(localStorage.getItem('token')).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(todoService.totalCountSignal()).toBe(0);
    expect(navSpy).toHaveBeenCalledWith(['/sign-in']);
  });
});
