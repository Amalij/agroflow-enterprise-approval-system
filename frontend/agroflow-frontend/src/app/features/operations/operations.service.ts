import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { OperationWorkspace } from './operations.models';

@Injectable({providedIn:'root'})
export class OperationsService {
  private readonly http = inject(HttpClient);
  list(workspace:string) {
    return this.http.get<OperationWorkspace>('/api/operations/' + encodeURIComponent(workspace));
  }
  action(workspace:string, id:string | null, action:string, values:Record<string,string|number>, files:File[]) {
    const data = new FormData();
    data.append('payload', new Blob([JSON.stringify({action, values})], {type:'application/json'}));
    files.forEach(file => data.append('documents',file,file.name));
    const url = '/api/operations/' + encodeURIComponent(workspace) + (id ? '/' + encodeURIComponent(id) : '') + '/actions';
    return this.http.post<void>(url,data);
  }
}
