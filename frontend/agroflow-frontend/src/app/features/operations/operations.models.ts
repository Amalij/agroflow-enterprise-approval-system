export interface OperationOption { value: string; label: string }
export interface OperationDocument { id: string; fileName: string }
export interface OperationRecord {
  id: string;
  reference: string;
  title: string;
  department: string;
  requester: string;
  status: string;
  amount: number | null;
  currency: string;
  updatedAt: string;
  details: { label: string; value: string }[];
  documents: OperationDocument[];
  allowedActions: string[];
  options?: Record<string, OperationOption[]>;
}
export interface OperationWorkspace {
  records: OperationRecord[];
  allowedCreateActions: string[];
  options: Record<string, OperationOption[]>;
}
export interface OperationField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'file';
  required?: boolean;
  min?: number;
  step?: number;
}
export interface OperationAction { label: string; fields: OperationField[] }
export interface WorkspaceConfig {
  title: string;
  description: string;
  actions: Record<string, OperationAction>;
}
const field = (key: string, label: string, type: OperationField['type'], required = true): OperationField => ({ key, label, type, required });
const comment = field('comment', 'Comments', 'textarea', false);
const money = (key: string, label: string): OperationField => ({ ...field(key, label, 'number'), min: 0, step: 0.01 });
const file = field('documents', 'Supporting documents', 'file');
const cashActions: Record<string, OperationAction> = {
  issue_cash: { label: 'Record cash issued', fields: [field('paymentReference', 'Disbursement reference', 'text'), field('issuedDate', 'Cash issued date', 'date'), comment] },
  submit_settlement: { label: 'Submit settlement', fields: [money('actualAmount', 'Actual expenditure'), money('returnedAmount', 'Unused cash returned'), field('expenseDate', 'Expense date', 'date'), file, comment] },
  verify_settlement: { label: 'Verify and complete', fields: [comment] },
  return_settlement: { label: 'Return for correction', fields: [field('comment', 'Reason for return', 'textarea')] }
};
export const WORKSPACES: Record<string, WorkspaceConfig> = {
  'iou-settlements': { title: 'IOU settlements', description: 'Manage approved cash advances, disbursements and settlement verification.', actions: cashActions },
  'petty-cash-settlements': { title: 'Petty cash settlements', description: 'Record cash issues, expenses, receipts and finance verification.', actions: cashActions },
  'procurement-review': { title: 'Purchase requests', description: 'Review approved purchases and initiate quotation collection.', actions: {
    start_quotations: { label: 'Request quotations', fields: [field('dueDate', 'Quotation deadline', 'date'), comment] }
  }},
  'suppliers': { title: 'Suppliers', description: 'Manage the approved supplier directory and contact details.', actions: {
    create_supplier: { label: 'Add supplier', fields: [field('name','Supplier name','text'),field('registrationNumber','Registration number','text'),field('email','Email','text'),field('phone','Telephone','text'),field('address','Address','textarea')] },
    update_supplier: { label: 'Edit supplier', fields: [field('name','Supplier name','text'),field('registrationNumber','Registration number','text'),field('email','Email','text'),field('phone','Telephone','text'),field('address','Address','textarea')] },
    deactivate_supplier: { label: 'Deactivate supplier', fields: [field('comment','Reason','textarea')] },
    activate_supplier: { label: 'Activate supplier', fields: [comment] }
  }},
  'quotations': { title: 'Supplier quotations', description: 'Record quotations, compare submitted prices by purchase request and select a supplier with justification.', actions: {
    add_quotation: { label: 'Add quotation', fields: [field('requestId','Purchase request','select'),field('supplierId','Supplier','select'),field('quotationNumber','Quotation number','text'),money('amount','Quotation total'),field('validUntil','Valid until','date'),file,comment] },
    select_supplier: { label: 'Select quotation', fields: [field('comment','Supplier selection justification','textarea')] },
    submit_purchase_approval: { label: 'Submit purchase for approval', fields: [comment] }
  }},
  'purchase-orders': { title: 'Purchase orders', description: 'Create and track purchase orders from approved supplier quotations.', actions: {
    create_purchase_order: { label: 'Create purchase order', fields: [field('quotationId','Approved quotation','select'),field('deliveryDate','Expected delivery','date'),field('deliveryAddress','Delivery location','textarea'),comment] },
    mark_ordered: { label: 'Mark as ordered', fields: [field('orderedDate','Order date','date'),comment] }
  }},
  'goods-received': { title: 'Goods receiving', description: 'Record partial and complete deliveries against purchase order line items.', actions: {
    record_receipt: { label: 'Record delivery', fields: [field('purchaseOrderItemId','Purchase order item','select'),field('deliveryNote','Delivery note number','text'),{...field('quantity','Quantity received','number'),min:1,step:1},field('receivedDate','Received date','date'),field('documents','Delivery documents','file', false),comment] }
  }},
  'invoices': { title: 'Invoices', description: 'Record supplier invoices and route them to Finance for verification.', actions: {
    record_invoice: { label: 'Record invoice', fields: [field('purchaseOrderId','Purchase order','select'),field('invoiceNumber','Invoice number','text'),field('invoiceDate','Invoice date','date'),money('amount','Invoice amount'),file,comment] },
    submit_invoice: { label: 'Send to Finance', fields: [comment] },
    verify_invoice: { label: 'Verify and complete', fields: [comment] },
    return_invoice: { label: 'Return invoice', fields: [field('comment','Reason for return','textarea')] }
  }}
};
