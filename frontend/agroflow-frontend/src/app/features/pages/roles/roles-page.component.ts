import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { finalize } from 'rxjs';
import { UserRole } from '../../users/models/user.model';
interface Permission {key:string;label:string;description:string}
interface RoleRecord {name:UserRole;description:string;permissions:string[];editable:boolean}
interface RoleDirectory {roles:RoleRecord[];permissions:Permission[]}
@Component({selector:'app-roles-page',standalone:true,imports:[FormsModule,MatCardModule,MatButtonModule,MatIconModule,MatCheckboxModule,MatProgressSpinnerModule],templateUrl:'./roles-page.component.html',styleUrl:'./roles-page.component.scss'})
export class RolesPageComponent implements OnInit {
  private readonly http=inject(HttpClient);private readonly destroy=inject(DestroyRef);
  directory:RoleDirectory|null=null;selected:RoleRecord|null=null;
  permissions=new Set<string>();loading=false;saving=false;error='';message='';
  ngOnInit(){this.load();}
  load(){this.loading=true;this.error='';this.http.get<RoleDirectory>('/api/admin/roles').pipe(finalize(()=>this.loading=false),takeUntilDestroyed(this.destroy)).subscribe({next:data=>this.directory=data,error:()=>this.error='Roles could not be loaded. Please retry.'});}
  select(role:RoleRecord){this.selected=role;this.permissions=new Set(role.permissions);this.message='';}
  toggle(key:string,value:boolean){if(value)this.permissions.add(key);else this.permissions.delete(key);}
  save(){if(!this.selected?.editable||this.saving)return;this.saving=true;this.error='';
    this.http.put<RoleRecord>('/api/admin/roles/'+encodeURIComponent(this.selected.name)+'/permissions',{permissions:[...this.permissions]}).pipe(finalize(()=>this.saving=false),takeUntilDestroyed(this.destroy)).subscribe({
      next:role=>{this.select(role);this.message='Role permissions saved.';this.load();},error:()=>this.error='Role permissions could not be updated. No changes were confirmed.'
    });
  }
}
