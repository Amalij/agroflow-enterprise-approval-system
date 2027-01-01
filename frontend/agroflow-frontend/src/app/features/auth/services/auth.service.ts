import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, firstValueFrom, Observable, of, switchMap, tap, timeout } from 'rxjs';
import { AuthCredentials, AuthSession, AuthUser, RegistrationRequest } from '../models/auth.model';
import { AUTH_CONFIG } from '../auth.config';
import { USER_ROLES } from '../../users/models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly userState = signal<AuthUser | null>(null);
  readonly currentUser = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => !!this.userState());
  readonly sessionUnavailable = signal(false);

  async restoreSession(): Promise<void> {
    await firstValueFrom(this.http.get<AuthUser>('/api/auth/me').pipe(
      timeout(8000),
      tap(user => this.accept(user)),
      catchError(error => {
        this.userState.set(null);
        this.sessionUnavailable.set(error?.status !== 401 && error?.status !== 403);
        return of(null);
      })
    ));
  }

  signIn(credentials: AuthCredentials): Observable<AuthSession> {
    return this.http.get<void>('/api/auth/csrf').pipe(
      switchMap(() => this.http.post<AuthSession>(AUTH_CONFIG.loginEndpoint, credentials)),
      tap(session => { this.accept(session.user); this.sessionUnavailable.set(false); })
    );
  }

  register(request: RegistrationRequest): Observable<void> {
    return this.http.get<void>('/api/auth/csrf').pipe(
      switchMap(() => this.http.post<void>('/api/auth/register', request))
    );
  }

  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', {}).pipe(tap(() => this.userState.set(null)));
  }

  clearSession(): void { this.userState.set(null); }

  private accept(user: AuthUser): void {
    if (!user?.email || !user.displayName || !USER_ROLES.includes(user.role)) throw new Error('Invalid session response');
    this.userState.set(user);
  }
}
