import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, Observable, of, tap, throwError } from 'rxjs';

import { AuditLog, AuditLogFilters } from '../models/administration.model';

@Injectable({ providedIn: 'root' })
export class AuditLogService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/admin/audit-logs';
  readonly loading = signal(false);

  readonly errorMessage = signal('');

  getAuditLogs(filters: AuditLogFilters): Observable<AuditLog[]> {
    this.loading.set(true);
    this.errorMessage.set('');
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value.trim()) params = params.set(key, value.trim());
    }
    return this.http.get<AuditLog[]>(this.apiUrl, { params }).pipe(

      catchError((error: unknown) => {
        this.errorMessage.set('Audit logs could not be loaded. Please try again.');
        return throwError(() => error);
      }),
      finalize(() => this.loading.set(false))
    );
  }

  
}