import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../auth/services/auth.service';
import { ApprovalActionDialogComponent, ApprovalActionDialogData } from '../approvals/approval-action-dialog.component';
import { ApprovalWorkflowProgressComponent } from '../../approvals/components/approval-workflow-progress/approval-workflow-progress.component';
import { CancelRequestDialogComponent, CancelRequestDialogData } from '../../requests/components/cancel-request-dialog/cancel-request-dialog.component';
import { RequestStatusChipComponent } from '../../requests/components/request-status-chip/request-status-chip.component';
import { ProcurementDecisionPayload, ProcurementRequest } from '../../procurement/models/procurement.model';
import { ProcurementService } from '../../procurement/services/procurement.service';

@Component({
  selector: 'app-procurement-details',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, ApprovalWorkflowProgressComponent, MatButtonModule, MatCardModule, MatDialogModule, MatDividerModule, MatIconModule, MatProgressBarModule, MatSnackBarModule, RequestStatusChipComponent, RouterLink],
  templateUrl: './procurement-details.component.html',
  styleUrl: './procurement-details.component.scss'
})
export class ProcurementDetailsComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly procurementService = inject(ProcurementService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  request?: ProcurementRequest;
  loading = true;

  saving = false;
  errorMessage = '';
  private userEmail = '';
  private userName = '';
  private canApprove = false;

  ngOnInit(): void { this.loadRequest(); }
  get canEditDraft(): boolean { return !!this.request && this.request.ownerEmail.toLowerCase() === this.userEmail.toLowerCase() && ['Draft', 'Returned'].includes(this.request.status); }
  get canCancel(): boolean { return !!this.request && this.request.ownerEmail.toLowerCase() === this.userEmail.toLowerCase() && ['Draft', 'Pending', 'Returned'].includes(this.request.status); }
  get canDecide(): boolean { return !!this.canApprove && !!this.request?.assignedApproverEmail && this.request.assignedApproverEmail.toLocaleLowerCase() === this.userEmail.toLocaleLowerCase() && ['Pending'].includes(this.request.status); }
  retry(): void { this.loadRequest(); }

  editDraft(): void { if (this.request && this.canEditDraft) void this.router.navigate(['/procurement/create'], { queryParams: { draftId: this.request.id } }); }

  cancelRequest(): void {
    const request = this.request;
    if (!request || !this.canCancel || this.saving) return;
    const data: CancelRequestDialogData = { requestId: request.id, title: request.requestTitle };
    this.dialog.open<CancelRequestDialogComponent, CancelRequestDialogData, boolean>(CancelRequestDialogComponent, { width: 'min(440px, calc(100vw - 32px))', maxWidth: 'calc(100vw - 32px)', data, autoFocus: false })
      .afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((confirmed) => { if (confirmed) this.performCancel(request); });
  }

  approve(): void { this.processDecision({ decision: 'approve' }); }
  reject(): void { this.openCommentDialog('reject'); }
  returnForChanges(): void { this.openCommentDialog('return'); }

  private loadRequest(): void {
    const user = this.authService.currentUser();
    const requestId = this.route.snapshot.paramMap.get('requestId');
    if (!user) { void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } }); return; }
    if (!requestId) { this.loading = false; this.errorMessage = 'A request ID is required.'; return; }
    this.userEmail = user.email;
    this.userName = user.displayName;
    this.canApprove = ['Supervisor', 'Manager', 'Finance', 'Management'].includes(user.role);
    this.loading = true;
    this.errorMessage = '';
    this.procurementService.getRequest(requestId, user.email, this.canApprove).pipe(finalize(() => this.loading = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (request) => { this.request = request; },
      error: () => { this.request=undefined; this.errorMessage = 'This record could not be loaded. It may be unavailable or you may not have access.'; }
    });
  }

  private performCancel(request: ProcurementRequest): void {
    
    this.saving = true;
    this.procurementService.cancel(request.id).pipe(finalize(() => this.saving = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => { this.request = updated; this.snackBar.open('Procurement request cancelled.', 'Dismiss', { duration: 3500 }); },
      error: () => this.snackBar.open('The request could not be cancelled.', 'Dismiss', { duration: 3500 })
    });
  }

  private openCommentDialog(decision: 'reject' | 'return'): void {
    const request = this.request;
    if (!request || !this.canDecide || this.saving) return;
    const data: ApprovalActionDialogData = { decision, requestId: request.id, title: request.requestTitle };
    this.dialog.open<ApprovalActionDialogComponent, ApprovalActionDialogData, string>(ApprovalActionDialogComponent, { width: 'min(500px, calc(100vw - 32px))', maxWidth: 'calc(100vw - 32px)', data, autoFocus: 'first-tabbable' })
      .afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((comment) => { if (comment) this.processDecision({ decision, comment }); });
  }

  private processDecision(payload: ProcurementDecisionPayload): void {
    const request = this.request;
    if (!request || !this.canDecide || this.saving) return;
    
    this.saving = true;
    this.procurementService.decide(request.id, payload).pipe(finalize(() => this.saving = false), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => { this.request = updated; this.snackBar.open('Procurement decision recorded.', 'Dismiss', { duration: 3500 }); },
      error: () => this.snackBar.open('The decision could not be recorded.', 'Dismiss', { duration: 3500 })
    });
  }
}