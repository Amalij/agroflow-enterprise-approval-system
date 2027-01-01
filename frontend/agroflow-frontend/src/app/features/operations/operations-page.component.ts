import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { OperationAction, OperationField, OperationRecord, OperationWorkspace, WORKSPACES } from './operations.models';
import { OperationsService } from './operations.service';

@Component({
  selector:'app-operations-page', standalone:true,
  imports:[CurrencyPipe,DatePipe,FormsModule,MatButtonModule,MatIconModule,MatProgressSpinnerModule],
  templateUrl:'./operations-page.component.html',styleUrl:'./operations-page.component.scss'
})
export class OperationsPageComponent implements OnInit {
  private readonly route=inject(ActivatedRoute);
  private readonly service=inject(OperationsService);
  private readonly destroy=inject(DestroyRef);
  readonly key=String(this.route.snapshot.data['workspace']);
  readonly config=WORKSPACES[this.key];
  workspace: OperationWorkspace | null=null;
  selected: OperationRecord | null=null;
  actionKey='';
  values: Record<string,string|number>={};
  documents:File[]=[];
  loading=false; saving=false; error=''; formError=''; message='';
  query=''; status='all'; sort='recent';

  ngOnInit(){this.load();}
  get action():OperationAction | undefined { return this.config.actions[this.actionKey]; }
  get statuses(){return [...new Set((this.workspace?.records??[]).map(row=>row.status))].sort();}
  get rows(){
    const q=this.query.trim().toLowerCase();
    const rows=(this.workspace?.records??[]).filter(row=>(this.status==='all'||row.status===this.status)&&(!q||[row.reference,row.title,row.department,row.requester,...row.details.map(d=>d.value)].join(' ').toLowerCase().includes(q)));
    return [...rows].sort((a,b)=>this.sort==='amount'?(a.amount??Infinity)-(b.amount??Infinity):Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  }
  get createActions(){return (this.workspace?.allowedCreateActions??[]).filter(key=>!!this.config.actions[key]);}
  rowActions(row:OperationRecord){return row.allowedActions.filter(key=>!!this.config.actions[key]);}
  options(field:OperationField){return this.selected?.options?.[field.key]??this.workspace?.options[field.key]??[];}
  documentUrl(id:string){return '/api/attachments/'+encodeURIComponent(id)+'/download';}
  load(){
    this.loading=true; this.error=''; this.workspace=null;
    this.service.list(this.key).pipe(finalize(()=>this.loading=false),takeUntilDestroyed(this.destroy)).subscribe({
      next:value=>this.workspace=value,error:err=>this.error=this.errorText(err,'Unable to load records. Please retry.')
    });
  }
  open(row:OperationRecord){this.selected=row;this.actionKey='';this.formError='';}
  begin(key:string,row:OperationRecord|null){
    if(!this.config.actions[key] || this.saving || !(row?this.rowActions(row):this.createActions).includes(key))return;
    this.selected=row;this.actionKey=key;this.values={};this.documents=[];this.formError='';
    for(const field of this.config.actions[key].fields) {
      if(field.type==='date') this.values[field.key]='';
      if(row && key==='update_supplier' && field.type!=='file') this.values[field.key]=row.details.find(d=>d.label===field.label)?.value??'';
    }
  }
  chooseFiles(event:Event){
    const input=event.target as HTMLInputElement;
    const files=Array.from(input.files??[]);
    this.formError='';
    if(files.length>5||files.some(file=>file.size>20*1024*1024||!['application/pdf','image/jpeg','image/png'].includes(file.type))){
      input.value='';this.documents=[];this.formError='Select at most 5 PDF, JPG or PNG files (20 MB each).';return;
    }
    this.documents=files;
  }
  close(){ if(this.saving)return;this.selected=null;this.actionKey='';this.formError='';this.documents=[]; }
  submit(){
    if(!this.action||this.saving)return;
    this.formError='';
    for(const field of this.action.fields){
      const value=this.values[field.key];
      if(field.type==='file'){
        if(field.required&&!this.documents.length){this.formError='Attach the required supporting documents.';return;}
      } else if(field.required&&(value==null||String(value).trim()==='')){
        this.formError='Complete '+field.label+'.';return;
      } else if(field.type==='number'&&value!=null&&( !Number.isFinite(Number(value)) || Number(value)<(field.min??0)|| (field.step===1&&!Number.isInteger(Number(value))))){
        this.formError='Enter a valid '+field.label.toLowerCase()+'.';return;
      }
    }
    this.saving=true;
    this.service.action(this.key,this.selected?.id??null,this.actionKey,this.values,this.documents).pipe(finalize(()=>this.saving=false),takeUntilDestroyed(this.destroy)).subscribe({
      next:()=>{this.message='Action recorded successfully.';this.selected=null;this.actionKey='';this.documents=[];this.load();},
      error:err=>this.formError=this.errorText(err,'Your action was not saved. Please retry.')
    });
  }
  private errorText(err:HttpErrorResponse,fallback:string):string {
    if(err.status===403)return 'You are not authorized to perform this action.';
    if(err.status===409)return 'This record has changed. Close the form and refresh before retrying.';
    return typeof err.error?.message==='string'?err.error.message:fallback;
  }
}
