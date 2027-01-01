import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, Observable, of, tap, throwError } from 'rxjs';

import { ApprovalConfiguration, SystemSettings } from '../models/administration.model';

@Injectable({ providedIn: 'root' })
export class AdministrationService {
  private readonly http = inject(HttpClient);
  private readonly configurationsUrl = '/api/admin/approval-configurations';
  private readonly settingsUrl = '/api/admin/settings';

  readonly loading = signal(false);
  readonly saving = signal(false);

  readonly errorMessage = signal('');

  getApprovalConfigurations(): Observable<ApprovalConfiguration[]> {
    this.loading.set(true);
    this.errorMessage.set('');
    return this.http.get<ApprovalConfiguration[]>(this.configurationsUrl).pipe(

      catchError((error: unknown) => {
        
        this.errorMessage.set('Approval configurations could not be loaded. Please try again.');
        return throwError(() => error);
      }),
      finalize(() => this.loading.set(false))
    );
  }

  saveApprovalConfiguration(configuration: ApprovalConfiguration): Observable<ApprovalConfiguration> {
    this.saving.set(true);
    const request = configuration.id ? this.http.put<ApprovalConfiguration>(`${this.configurationsUrl}/${encodeURIComponent(configuration.id)}`, configuration) : this.http.post<ApprovalConfiguration>(this.configurationsUrl, configuration);
    return request.pipe(finalize(() => this.saving.set(false)));
  }

  setApprovalConfigurationStatus(id: string, active: boolean): Observable<ApprovalConfiguration> {
    this.saving.set(true);
    const request = this.http.patch<ApprovalConfiguration>(`${this.configurationsUrl}/${encodeURIComponent(id)}`, { active });
    return request.pipe(finalize(() => this.saving.set(false)));
  }

  getSystemSettings(): Observable<SystemSettings> {
    this.loading.set(true);
    this.errorMessage.set('');
    return this.http.get<SystemSettings>(this.settingsUrl).pipe(

      catchError((error: unknown) => {
        
        this.errorMessage.set('System settings could not be loaded. Please try again.');
        return throwError(() => error);
      }),
      finalize(() => this.loading.set(false))
    );
  }

  saveSystemSettings(settings: SystemSettings): Observable<SystemSettings> {
    this.saving.set(true);
    const request = this.http.put<SystemSettings>(this.settingsUrl, settings);
    return request.pipe(finalize(() => this.saving.set(false)));
  }

  

  

  
}