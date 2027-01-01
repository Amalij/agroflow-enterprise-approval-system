import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../auth/services/auth.service';
import { RequestRecord, REQUEST_STATUSES } from '../../requests/models/request.model';
import { ApprovalRecord } from '../../approvals/models/approval.model';
import { RequestStatusChipComponent } from '../../requests/components/request-status-chip/request-status-chip.component';
export interface DashboardSummary {
  counts: {myRequests:number;myPending:number;pendingApprovals:number;approved:number;rejected:number;returned:number;outstandingIOUs:number;pendingSettlements:number;pendingPurchases:number;purchaseOrders:number};
  statusCounts: {status:string;count:number}[];
  modules: {type:string;total:number;pending:number;completed:number}[];
  monthly: {month:string;count:number}[];
  departments: {name:string;count:number}[];
  departmentOptions:string[];
  recentRequests: RequestRecord[];
  pendingApprovals: ApprovalRecord[];
}
@Component({
  selector:'app-dashboard-page',standalone:true,
  imports:[CurrencyPipe,DatePipe,FormsModule,MatButtonModule,MatCardModule,MatIconModule,MatProgressSpinnerModule,RouterLink,RequestStatusChipComponent],
  templateUrl:'./dashboard-page.component.html',styleUrl:'./dashboard-page.component.scss'
})
export class DashboardPageComponent implements OnInit {
  readonly auth=inject(AuthService);
  private readonly http=inject(HttpClient);
  private readonly destroy=inject(DestroyRef);
  snapshot:DashboardSummary|null=null;
  loading=false;error='';dateFrom='';dateTo='';department='';status='';
  readonly statuses=REQUEST_STATUSES;
  get isApprover(){return ['Supervisor','Manager','Finance','Management'].includes(this.auth.currentUser()?.role??'');}
  get canReport(){return ['Manager','Management','Finance','Procurement','Admin'].includes(this.auth.currentUser()?.role??'');}
  get metrics(){
    const c=this.snapshot?.counts;if(!c)return [];
    return [
      {label:'My requests',value:c.myRequests,icon:'description'},
      {label:'My pending requests',value:c.myPending,icon:'pending_actions'},
      ...(this.isApprover?[{label:'Pending approvals',value:c.pendingApprovals,icon:'fact_check'}]:[]),
      {label:'Approved',value:c.approved,icon:'check_circle'},
      {label:'Returned',value:c.returned,icon:'reply'},
      {label:'Rejected',value:c.rejected,icon:'cancel'},
      {label:'Outstanding IOUs',value:c.outstandingIOUs,icon:'account_balance_wallet'},
      {label:'Pending settlements',value:c.pendingSettlements,icon:'receipt_long'},
      {label:'Pending purchases',value:c.pendingPurchases,icon:'shopping_cart'},
      {label:'Purchase orders',value:c.purchaseOrders,icon:'inventory_2'}
    ];
  }
  ngOnInit(){this.load();}
  load(){
    if(this.dateFrom&&this.dateTo&&this.dateFrom>this.dateTo){this.error='End date must be on or after start date.';return;}
    this.loading=true;this.error='';
    let params=new HttpParams();
    for(const [key,value] of Object.entries({dateFrom:this.dateFrom,dateTo:this.dateTo,department:this.department,status:this.status}))if(value)params=params.set(key,value);
    this.http.get<DashboardSummary>('/api/dashboard',{params}).pipe(finalize(()=>this.loading=false),takeUntilDestroyed(this.destroy)).subscribe({
      next:result=>this.snapshot=result,error:()=>{this.snapshot=null;this.error='Dashboard data could not be loaded. Please retry.';}
    });
  }
  bar(value:number,values:number[]){return Math.max(0,Math.min(100,100*value/Math.max(...values,1)));}
  statusBar(value:number){return this.bar(value,(this.snapshot?.statusCounts??[]).map(item=>item.count));}
  monthlyBar(value:number){return this.bar(value,(this.snapshot?.monthly??[]).map(item=>item.count));}
  departmentBar(value:number){return this.bar(value,(this.snapshot?.departments??[]).map(item=>item.count));}
  requestPath(req:RequestRecord){
    return [req.type==='IOU'?'/iou':req.type==='Petty Cash'?'/petty-cash':'/procurement',req.id];
  }
}
