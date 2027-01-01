import { Routes } from '@angular/router';
import { roleGuard } from '../auth/role.guard';

const page = () => import('../operations/operations-page.component').then((module) => module.OperationsPageComponent);

export const PROCUREMENT_ROUTES: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('../pages/procurement/procurement-list.component').then((module) => module.ProcurementListComponent), data: { title: 'Procurement Management', breadcrumb: 'Procurement' } },
  { path: 'create', loadComponent: () => import('../pages/procurement/procurement-form.component').then((module) => module.ProcurementFormComponent), data: { title: 'Create Procurement Request', breadcrumb: 'Create Procurement Request' } },
  { path: 'purchase-requests', pathMatch: 'full', redirectTo: '' },
  { path: 'review', loadComponent: page, canActivate: [roleGuard], data: { workspace: 'procurement-review', roles: ['Procurement'], title: 'Purchase review', breadcrumb: 'Purchase review' } },
  { path: 'quotations', loadComponent: page, canActivate: [roleGuard], data: { workspace: 'quotations', roles: ['Procurement'], title: 'Quotations', breadcrumb: 'Quotations' } },
  { path: 'suppliers', loadComponent: page, canActivate: [roleGuard], data: { workspace: 'suppliers', roles: ['Procurement'], title: 'Suppliers', breadcrumb: 'Suppliers' } },
  { path: 'purchase-orders', loadComponent: page, canActivate: [roleGuard], data: { workspace: 'purchase-orders', roles: ['Procurement'], title: 'Purchase Orders', breadcrumb: 'Purchase Orders' } },
  { path: 'goods-received', loadComponent: page, canActivate: [roleGuard], data: { workspace: 'goods-received', roles: ['Procurement'], title: 'Goods Received', breadcrumb: 'Goods Received' } },
  { path: 'invoices', loadComponent: page, canActivate: [roleGuard], data: { workspace: 'invoices', roles: ['Procurement', 'Finance'], title: 'Invoices', breadcrumb: 'Invoices' } },
  { path: ':requestId', loadComponent: () => import('../pages/procurement/procurement-details.component').then((module) => module.ProcurementDetailsComponent), data: { title: 'Procurement Details', breadcrumb: 'Procurement Details' } }
];