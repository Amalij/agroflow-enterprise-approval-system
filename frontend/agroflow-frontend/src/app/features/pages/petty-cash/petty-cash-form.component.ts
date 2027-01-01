import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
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
import { PETTY_CASH_CATEGORIES, PettyCashRequest, PettyCashRequestPayload } from '../../petty-cash/models/petty-cash.model';
import { PettyCashService } from '../../petty-cash/services/petty-cash.service';

function requiredExpenseDate(control: AbstractControl): ValidationErrors | null {
  if (!(control.value instanceof Date) || Number.isNaN(control.value.getTime())) return { required: true };
  const selected = new Date(control.value.getFullYear(), control.value.getMonth(), control.value.getDate());
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return selected < today ? { pastDate: true } : null;
}

@Component({
  selector: 'app-petty-cash-form',
  standalone: true,
  imports: [
    MatButtonModule, MatCardModule, MatDatepickerModule, MatDividerModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatNativeDateModule, MatProgressSpinnerModule, MatSelectModule,
    MatSnackBarModule, ReactiveFormsModule, RouterLink
  ],
  templateUrl: './petty-cash-form.component.html',
  styleUrl: './petty-cash-form.component.scss'
})
export class PettyCashFormComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly departmentService = inject(DepartmentService);
  private readonly pettyCashService = inject(PettyCashService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly categories = PETTY_CASH_CATEGORIES;
  readonly minExpenseDate = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  readonly form = new FormGroup({
    purpose: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(10), Validators.maxLength(2000)] }),
    amount: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(0.01)] }),
    expenseDate: new FormControl<Date | null>(null, { validators: [requiredExpenseDate] }),
    departmentId: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(1)] }),
    expenseCategory: new FormControl<(typeof PETTY_CASH_CATEGORIES)[number] | null>(null, { validators: [Validators.required] }),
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
  get pageTitle(): string { return this.isEditingDraft ? 'Edit Petty Cash Draft' : 'Create Petty Cash Request'; }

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
  cancel(): void { void this.router.navigateByUrl(this.draftId ? `/petty-cash/${encodeURIComponent(this.draftId)}` : '/petty-cash'); }

  private loadDepartments(): void {
    this.departmentService.getDepartments().pipe(finalize(() => this.loadingDepartments = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (departments) => { this.departments = departments.filter(department=>department.active); },
      error: () => { this.departments = []; this.errorMessage = 'Departments could not be loaded. Please try again.'; }
    });
  }

  private loadDraft(ownerEmail: string, requesterName: string): void {
    this.loadingDraft = true;
    this.pettyCashService.getRequest(this.draftId, ownerEmail, false).pipe(finalize(() => this.loadingDraft = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (request) => { if (['Draft', 'Returned'].includes(request.status)) this.patchForm(request); else { this.draftLoadFailed = true; this.errorMessage = 'Only draft or returned requests may be edited.'; } },
      error: () => { this.draftLoadFailed = true; this.errorMessage = 'This request could not be loaded for editing.'; }
    });
  }

  private patchForm(request: PettyCashRequest): void {
    this.form.patchValue({
      purpose: request.purpose, description: request.description, amount: request.amount,
      expenseDate: new Date(`${request.expenseDate.slice(0, 10)}T12:00:00`), departmentId: request.departmentId,
      expenseCategory: request.expenseCategory, additionalNotes: request.additionalNotes ?? ''
    });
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
      ? this.draftId ? this.pettyCashService.updateDraft(this.draftId, payload) : this.pettyCashService.saveDraft(payload)
      : this.draftId ? this.pettyCashService.submitDraft(this.draftId, payload) : this.pettyCashService.submit(payload);
    request$.pipe(finalize(() => this.saving = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (request) => this.finishSave(request, action),
      error: () => { this.errorMessage = 'Your request could not be saved. Please check your connection and try again.'; }
    });
  }

  

  private toPayload(department: Department): PettyCashRequestPayload {
    const value = this.form.getRawValue();
    return {
      purpose: value.purpose.trim(), description: value.description.trim(), amount: value.amount ?? 0,
      expenseDate: this.toISODate(value.expenseDate), departmentId: department.id, departmentName: department.name,
      expenseCategory: value.expenseCategory ?? 'Other', additionalNotes: value.additionalNotes.trim(), attachments: this.selectedFiles
    };
  }

  private toISODate(date: Date | null): string {
    if (!date) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private finishSave(request: PettyCashRequest, action: 'draft' | 'submit'): void {
    this.snackBar.open(action === 'draft' ? 'Petty Cash request saved as draft.' : 'Petty Cash request submitted for approval.', 'Dismiss', { duration: 3500 });
    void this.router.navigate(['/petty-cash', request.id]);
  }
}