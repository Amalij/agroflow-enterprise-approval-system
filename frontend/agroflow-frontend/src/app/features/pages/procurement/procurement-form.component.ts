import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../auth/services/auth.service';
import { DepartmentService } from '../../departments/models/services/department.service';
import { Department } from '../../departments/models/department.model';
import { PROCUREMENT_CATEGORIES, ProcurementCategory, ProcurementItem, ProcurementRequest, ProcurementRequestPayload } from '../../procurement/models/procurement.model';
import { ProcurementService } from '../../procurement/services/procurement.service';

function requiredFutureDate(control: AbstractControl): ValidationErrors | null {
  if (!(control.value instanceof Date) || Number.isNaN(control.value.getTime())) return { required: true };
  const selected = new Date(control.value.getFullYear(), control.value.getMonth(), control.value.getDate());
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return selected < today ? { pastDate: true } : null;
}

@Component({
  selector: 'app-procurement-form',
  standalone: true,
  imports: [MatButtonModule, MatCardModule, MatDatepickerModule, MatDividerModule, MatFormFieldModule, MatIconModule, MatInputModule, MatNativeDateModule, MatProgressSpinnerModule, MatSelectModule, MatSnackBarModule, ReactiveFormsModule, RouterLink],
  templateUrl: './procurement-form.component.html',
  styleUrl: './procurement-form.component.scss'
})
export class ProcurementFormComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly departmentService = inject(DepartmentService);
  private readonly procurementService = inject(ProcurementService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly categories: readonly ProcurementCategory[] = PROCUREMENT_CATEGORIES;
  readonly minDate = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  readonly form = new FormGroup({
    requestTitle: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(140)] }),
    departmentId: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(1)] }),
    category: new FormControl<ProcurementCategory | null>(null, { validators: [Validators.required] }),
    items: new FormArray([this.itemGroup()]),
    requiredDate: new FormControl<Date | null>(null, { validators: [requiredFutureDate] }),
    justification: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10), Validators.maxLength(2000)] }),
    preferredSupplier: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(160)] }),
    additionalNotes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] })
  });

  departments: Department[] = [];


  loadingDepartments = true;
  loadingDraft = false;
  draftLoadFailed = false;
  saving = false;
  errorMessage = '';
  draftId = '';
  selectedFiles: File[] = [];
  existingAttachmentName = '';

  get isEditingDraft(): boolean { return !!this.draftId; }
  get pageTitle(): string { return this.isEditingDraft ? 'Edit Procurement Draft' : 'Create Procurement Request'; }

  private itemGroup(item?: ProcurementItem) {
    return new FormGroup({
      name: new FormControl(item?.name ?? '', {nonNullable:true,validators:[Validators.required,Validators.maxLength(120)]}),
      description: new FormControl(item?.description ?? '', {nonNullable:true,validators:[Validators.required,Validators.maxLength(500)]}),
      quantity: new FormControl<number | null>(item?.quantity ?? null, {validators:[Validators.required,Validators.min(1),Validators.pattern(/^[0-9]+$/)]}),
      estimatedUnitPrice: new FormControl<number | null>(item?.estimatedUnitPrice ?? null, {validators:[Validators.required,Validators.min(0.01)]})
    });
  }
  get items(){return this.form.controls.items;}
  addItem(){this.items.push(this.itemGroup());}
  removeItem(index:number){if(this.items.length>1)this.items.removeAt(index);}
  lineTotal(index:number){const item=this.items.at(index).getRawValue();return this.procurementService.calculateEstimatedTotal(item.quantity??0,item.estimatedUnitPrice??0);}
  get estimatedTotal(){return this.items.controls.reduce((total,_,index)=>total+this.lineTotal(index),0);}

  ngOnInit(): void {
    const user = this.authService.currentUser();
    if (!user) { void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } }); return; }
    this.draftId = this.route.snapshot.queryParamMap.get('draftId') ?? '';
    this.loadDepartments();
    if (this.draftId) this.loadDraft(user.email, user.displayName);
  }

  onFileSelected(event:Event):void {
    const input=event.target as HTMLInputElement;
    const files=Array.from(input.files??[]);
    this.errorMessage='';
    if(files.length>5||files.some(file=>file.size>20*1024*1024||!['application/pdf','image/jpeg','image/png'].includes(file.type))){
      this.errorMessage='Select at most 5 PDF, JPG or PNG files, each no larger than 20 MB.';input.value='';return;
    }
    this.selectedFiles=files;input.value='';
  }

  removeAttachment(): void { this.selectedFiles = []; }
  saveDraft(): void { this.persist('draft'); }
  submitForApproval(): void { this.persist('submit'); }
  cancel(): void { void this.router.navigateByUrl(this.draftId ? `/procurement/${encodeURIComponent(this.draftId)}` : '/procurement'); }

  private loadDepartments(): void {
    this.departmentService.getDepartments().pipe(finalize(() => this.loadingDepartments = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (departments) => { this.departments = departments.filter(department=>department.active); },
      error: () => { this.departments = []; this.errorMessage = 'Departments could not be loaded. Please try again.'; }
    });
  }

  private loadDraft(ownerEmail: string, requesterName: string): void {
    this.loadingDraft = true;
    this.procurementService.getRequest(this.draftId, ownerEmail, false).pipe(finalize(() => this.loadingDraft = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (request) => { if (['Draft', 'Returned'].includes(request.status)) this.patchForm(request); else { this.draftLoadFailed = true; this.errorMessage = 'Only draft or returned requests may be edited.'; } },
      error: () => { this.draftLoadFailed = true; this.errorMessage = 'This request could not be loaded for editing.'; }
    });
  }

  private patchForm(request: ProcurementRequest): void {
    this.form.patchValue({
      requestTitle: request.requestTitle,
      departmentId: request.departmentId,
      category: request.category,
      requiredDate: new Date(`${request.requiredDate.slice(0, 10)}T12:00:00`),
      justification: request.justification,
      preferredSupplier: request.preferredSupplier ?? '',
      additionalNotes: request.additionalNotes ?? ''
    });
    this.items.clear();
    request.items.forEach(item => this.items.push(this.itemGroup(item)));
    if(!this.items.length)this.addItem();
    this.existingAttachmentName = request.attachments.map(file=>file.fileName).join(', ');
  }

  private persist(action: 'draft' | 'submit'): void {
    this.errorMessage = '';
    if (this.form.invalid || this.saving || this.loadingDraft || this.draftLoadFailed || this.loadingDepartments) { this.form.markAllAsTouched(); return; }
    const user = this.authService.currentUser();
    if (!user) return;
    const department = this.departments.find((item) => item.id === this.form.controls.departmentId.value);
    if (!department) { this.errorMessage = 'Select an available department.'; return; }
    const payload = this.toPayload(department);
    

    this.saving = true;
    const request$ = action === 'draft'
      ? this.draftId ? this.procurementService.updateDraft(this.draftId, payload) : this.procurementService.saveDraft(payload)
      : this.draftId ? this.procurementService.submitDraft(this.draftId, payload) : this.procurementService.submit(payload);
    request$.pipe(finalize(() => this.saving = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (request) => this.finishSave(request, action),
      error: () => { this.errorMessage = 'Your request could not be saved. Please check your connection and try again.'; }
    });
  }

  

  private toPayload(department: Department): ProcurementRequestPayload {
    const value = this.form.getRawValue();
    return {
      requestTitle: value.requestTitle.trim(),
      departmentId: department.id,
      departmentName: department.name,
      category: value.category ?? 'Other',
      items: value.items.map((item,index) => ({ name:item.name.trim(),description:item.description.trim(),quantity:item.quantity??0,estimatedUnitPrice:item.estimatedUnitPrice??0,estimatedTotalAmount:this.lineTotal(index) })),
      requiredDate: this.toISODate(value.requiredDate),
      justification: value.justification.trim(),
      preferredSupplier: value.preferredSupplier.trim(),
      additionalNotes: value.additionalNotes.trim(),
      attachments: this.selectedFiles
    };
  }

  private toISODate(date: Date | null): string {
    if (!date) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private finishSave(request: ProcurementRequest, action: 'draft' | 'submit'): void {
    this.snackBar.open(action === 'draft' ? 'Procurement request saved as draft.' : 'Procurement request submitted for approval.', 'Dismiss', { duration: 3500 });
    void this.router.navigate(['/procurement', request.id]);
  }
}