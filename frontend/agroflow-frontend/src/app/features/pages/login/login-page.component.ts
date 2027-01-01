import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../auth/services/auth.service';

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [MatIconModule, ReactiveFormsModule, RouterLink],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.scss'
})
export class LoginPageComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly signup = this.route.snapshot.data['signup'] === true;
  readonly loginForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    rememberMe: new FormControl(false, { nonNullable: true })
  });
  readonly signupForm = new FormGroup({
    displayName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120), Validators.pattern(/.*\S.*/)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(12), Validators.maxLength(128)] }),
    confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] })
  }, { validators: group => group.get('password')?.value === group.get('confirmPassword')?.value ? null : { mismatch: true } });
  get authUnavailable() { return this.authService.sessionUnavailable(); }
  showPassword = false;
  showConfirmation = false;
  submitting = false;
  errorMessage = '';
  forgotMessage = '';
  registered = false;

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) void this.router.navigateByUrl('/dashboard');
  }

  signIn(): void {
    this.errorMessage = '';
    this.forgotMessage = '';
    if (this.loginForm.invalid || this.submitting) {
      this.loginForm.markAllAsTouched();
      return;
    }
    const credentials = this.loginForm.getRawValue();
    this.submitting = true;
    this.authService.signIn({ ...credentials, email: credentials.email.trim().toLowerCase() })
      .pipe(finalize(() => this.submitting = false), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl(this.getReturnUrl()),
        error: error => this.errorMessage = error?.status === 401 || error?.status === 403
          ? 'Unable to sign in. Check your credentials or account access.'
          : error?.status === 429 ? 'Too many attempts. Please try again later.'
          : 'Unable to reach the sign-in service. Please try again or contact your administrator.'
      });
  }

  register(): void {
    this.errorMessage = '';
    if (this.signupForm.invalid || this.submitting) {
      this.signupForm.markAllAsTouched();
      return;
    }
    const { displayName, email, password } = this.signupForm.getRawValue();
    this.submitting = true;
    this.authService.register({ displayName: displayName.trim(), email: email.trim().toLowerCase(), password })
      .pipe(finalize(() => this.submitting = false), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => { this.registered = true; this.signupForm.reset(); },
        error: error => this.errorMessage = error?.status === 429 ? 'Too many attempts. Please try again later.'
          : error?.status === 400 ? 'Please check your details and password requirements.'
          : 'Unable to submit your registration request. Try again or contact your administrator.'
      });
  }

  showPasswordResetGuidance(): void {
    this.forgotMessage = 'For password recovery, contact your organization’s AgroFlow administrator.';
  }

  private getReturnUrl(): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    return url?.startsWith('/') && !url.startsWith('//') && !url.includes('\\') && !/^\/(login|signup)([/?#]|$)/.test(url) ? url : '/dashboard';
  }
}
