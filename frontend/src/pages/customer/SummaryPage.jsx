import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Plus,
  Printer,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import { customerApi } from '../../api/customerApi.js';
import CasePreviewCanvas from '../../components/customer/CasePreviewCanvas.jsx';
import PriceSummaryBar from '../../components/customer/PriceSummaryBar.jsx';
import { useSelection } from '../../context/SelectionContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatMoney, getErrorMessage } from '../../utils/format.js';

const LIVE_STEPS = [
  { key: 'PENDING', label: 'Sent to Counter', icon: Clock },
  { key: 'CONFIRMED', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'PRINTING', label: 'Printing Now', icon: Printer },
  { key: 'READY', label: 'Ready for Pickup', icon: Sparkles },
];

export default function SummaryPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const {
    stationCode,
    brand,
    phoneModel,
    caseType,
    blankColor,
    designSource,
    designTemplate,
    uploadedAsset,
    customText,
    customization,
    quantity,
    priority,
    customerName,
    customerPhone,
    notes,
    submittedOrder,
    catalogVersion,
    pricing,
    hasDesignSelected,
    setQuantity,
    setPriority,
    setCustomerInfo,
    setSubmittedOrder,
    resetSelection,
  } = useSelection();

  const [checkingStock, setCheckingStock] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [availabilityError, setAvailabilityError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const checkLiveStock = useCallback(async () => {
    if (!phoneModel?.id || !caseType?.id || submittedOrder) return;

    setCheckingStock(true);
    setAvailabilityError('');
    try {
      const res = await customerApi.checkAvailability({
        phoneModelId: phoneModel.id,
        caseTypeId: caseType.id,
        blankColor,
        quantity,
      });
      setAvailability(res.data);
    } catch (err) {
      setAvailability(null);
      setAvailabilityError(
        getErrorMessage(err, 'Unable to verify live blank stock right now.')
      );
    } finally {
      setCheckingStock(false);
    }
  }, [phoneModel?.id, caseType?.id, blankColor, quantity, submittedOrder]);

  useEffect(() => {
    checkLiveStock();
  }, [checkLiveStock, catalogVersion]);

  // Listen for live Socket.io status updates on the submitted ticket
  useEffect(() => {
    if (!submittedOrder?.id) return undefined;

    const handleLiveStatus = (event) => {
      const payload = event.detail;
      if (payload?.orderId === submittedOrder.id && payload?.order) {
        setSubmittedOrder(payload.order);
      }
    };

    window.addEventListener('kiosk:order_status_changed', handleLiveStatus);

    const pollId = setInterval(async () => {
      try {
        const res = await customerApi.getSelection(submittedOrder.id);
        if (res.data) setSubmittedOrder(res.data);
      } catch {
        // Ignore transient poll errors
      }
    }, 15000);

    return () => {
      window.removeEventListener('kiosk:order_status_changed', handleLiveStatus);
      clearInterval(pollId);
    };
  }, [submittedOrder?.id, setSubmittedOrder]);

  const handleSubmitOrder = async () => {
    setSubmitError('');
    setSubmitting(true);

    try {
      const itemPayload = {
        phoneModelId: phoneModel.id,
        caseTypeId: caseType.id,
        blankColor,
        designSource,
        designTemplateId:
          designSource === 'CATALOG' ? designTemplate?.id : undefined,
        uploadedAssetId:
          designSource === 'CUSTOMER_UPLOAD' ? uploadedAsset?.id : undefined,
        customText: customText.trim() || undefined,
        customizationJson: customization,
        quantity,
      };

      const res = await customerApi.createSelection(
        {
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          notes: notes.trim() || undefined,
          priority,
          status: 'PENDING',
          items: [itemPayload],
        },
        stationCode
      );

      setSubmittedOrder(res.data);
      toast.success(`Order ${res.data.orderCode} sent to print counter!`);
    } catch (err) {
      setSubmitError(
        getErrorMessage(err, 'Could not submit order. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Post-Submission Live Confirmation Screen
  if (submittedOrder) {
    const currentStatusIndex = LIVE_STEPS.findIndex(
      (s) => s.key === submittedOrder.status
    );
    const isCompleted = submittedOrder.status === 'COMPLETED';
    const isCancelled = submittedOrder.status === 'CANCELLED';

    return (
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl sm:p-10">
          <div
            className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${
              isCancelled
                ? 'bg-rose-100 text-rose-600'
                : 'bg-emerald-100 text-emerald-600'
            }`}
          >
            {isCancelled ? (
              <AlertCircle className="h-10 w-10" />
            ) : (
              <CheckCircle2 className="h-10 w-10" />
            )}
          </div>

          <h1 className="mt-5 text-3xl font-extrabold text-slate-900">
            {isCancelled
              ? 'Order Cancelled'
              : isCompleted
                ? 'Order Completed — Thank You!'
                : 'Order Sent to Print Counter!'}
          </h1>

          <p className="mt-2 text-base text-slate-600">
            Show this ticket code at the shop counter
          </p>

          <div className="mx-auto mt-5 inline-block rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50 px-8 py-4">
            <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
              Pickup Ticket Code
            </p>
            <p className="mt-1 font-mono text-3xl font-black tracking-wider text-slate-900 sm:text-4xl">
              {submittedOrder.orderCode}
            </p>
          </div>

          {!isCancelled && (
            <div className="mt-8 grid gap-3 sm:grid-cols-4">
              {LIVE_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const active =
                  isCompleted ||
                  (currentStatusIndex >= 0 && idx <= currentStatusIndex);

                return (
                  <div
                    key={step.key}
                    className={`flex flex-col items-center gap-2 rounded-2xl border p-4 ${
                      active
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                    <span className="text-xs font-bold">{step.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-50 px-6 py-4 text-left">
            <div>
              <p className="text-sm font-bold text-slate-900">
                {submittedOrder.customerName || 'Walk-in Customer'}
              </p>
              <p className="text-xs text-slate-500">
                Total Amount • {submittedOrder.priority} Print
              </p>
            </div>
            <p className="text-2xl font-black text-slate-900">
              {formatMoney(submittedOrder.totalAmount)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              resetSelection();
              navigate('/');
            }}
            className="touch-card mt-8 inline-flex items-center gap-2 rounded-2xl bg-brand-600 px-8 py-4 text-lg font-extrabold text-white shadow-lg hover:bg-brand-700"
          >
            Design Another Case
          </button>
        </div>
      </div>
    );
  }

  // Guard incomplete state
  if (!phoneModel || !caseType || !hasDesignSelected) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-12 text-center">
        <h1 className="text-2xl font-extrabold text-slate-900">
          Finish Your Selection First
        </h1>
        <p className="mt-2 text-base text-slate-500">
          Make sure you have picked a phone model, case style, and design.
        </p>
        <button
          type="button"
          onClick={() =>
            navigate(
              !phoneModel ? '/brands' : !caseType ? '/case-types' : '/designs'
            )
          }
          className="touch-card mt-6 rounded-2xl bg-brand-600 px-7 py-4 text-base font-bold text-white shadow-md"
        >
          Continue Selection
        </button>
      </div>
    );
  }

  const activeImageUrl =
    designSource === 'CATALOG'
      ? designTemplate?.imageUrl || ''
      : designSource === 'CUSTOMER_UPLOAD'
        ? uploadedAsset?.publicUrl || ''
        : '';

  const stockUnavailable =
    Boolean(availabilityError) || (availability && availability.available === false);

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-6">
          <p className="text-sm font-bold uppercase tracking-wider text-brand-600">
            Step 5 of 5
          </p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">
            Review Your Custom Phone Case
          </h1>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-12">
          {/* Preview & Quantity */}
          <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <div className="flex justify-center rounded-2xl bg-slate-100 py-6">
              <CasePreviewCanvas
                phoneModel={phoneModel}
                caseType={caseType}
                blankColor={blankColor}
                imageUrl={activeImageUrl}
                customText={customText}
                customization={customization}
                size="md"
              />
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Phone Model</span>
                <span className="font-bold text-slate-900">
                  {brand?.name} {phoneModel.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Case Style</span>
                <span className="font-bold text-slate-900">
                  {caseType.name} ({blankColor})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Artwork</span>
                <span className="font-bold text-slate-900">
                  {designSource === 'CATALOG'
                    ? designTemplate?.title
                    : designSource === 'CUSTOMER_UPLOAD'
                      ? uploadedAsset?.originalName
                      : 'Custom Text'}
                </span>
              </div>
            </div>

            {/* Big Quantity Stepper */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4">
              <span className="text-sm font-bold text-slate-800">Quantity</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity(quantity - 1)}
                  className="touch-card flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 disabled:opacity-40"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-8 text-center text-xl font-black text-slate-900">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity(quantity + 1)}
                  className="touch-card flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Customer Info, Print Speed & Totals */}
          <div className="space-y-5 lg:col-span-7">
            {stockUnavailable && (
              <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <span>
                  {availabilityError ||
                    availability?.reason ||
                    'Not enough blank stock for the selected quantity.'}
                </span>
              </div>
            )}

            {submitError && (
              <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-extrabold text-slate-900">
                Your Details (Optional)
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) =>
                      setCustomerInfo({ customerName: e.target.value })
                    }
                    placeholder="For counter pickup callout"
                    className="h-14 w-full rounded-2xl border-2 border-slate-200 px-4 text-base focus:border-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) =>
                      setCustomerInfo({ customerPhone: e.target.value })
                    }
                    placeholder="Optional contact number"
                    className="h-14 w-full rounded-2xl border-2 border-slate-200 px-4 text-base focus:border-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Special Notes for Print Operator
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setCustomerInfo({ notes: e.target.value })}
                  placeholder="e.g. Please brighten photo slightly"
                  className="h-14 w-full rounded-2xl border-2 border-slate-200 px-4 text-base focus:border-brand-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Print Priority */}
            <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-extrabold text-slate-900">
                Print Speed
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPriority('NORMAL')}
                  className={`touch-card flex items-center justify-between rounded-2xl border-2 p-4 text-left ${
                    priority === 'NORMAL'
                      ? 'border-brand-600 bg-brand-50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <p className="text-base font-extrabold text-slate-900">
                      Standard Queue
                    </p>
                    <p className="text-xs text-slate-500">
                      Printed in order received
                    </p>
                  </div>
                  <span className="text-sm font-bold text-emerald-700">
                    Included
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPriority('EXPRESS')}
                  className={`touch-card flex items-center justify-between rounded-2xl border-2 p-4 text-left ${
                    priority === 'EXPRESS'
                      ? 'border-amber-500 bg-amber-50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Zap className="h-5 w-5 text-amber-500" />
                    <div>
                      <p className="text-base font-extrabold text-slate-900">
                        Express Priority
                      </p>
                      <p className="text-xs text-slate-500">
                        Jump straight to next print
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-amber-800">
                    +$5.00
                  </span>
                </button>
              </div>
            </div>

            {/* Order Total Breakdown */}
            <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>
                    Case Blank ({formatMoney(pricing.blankPrice)}
                    {pricing.setupFee > 0
                      ? ` + ${formatMoney(pricing.setupFee)} setup`
                      : ''}
                    )
                  </span>
                  <span>
                    {formatMoney(pricing.blankPrice + pricing.setupFee)}
                  </span>
                </div>

                {pricing.designExtra > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Premium Artwork Add-on</span>
                    <span>+{formatMoney(pricing.designExtra)}</span>
                  </div>
                )}

                <div className="flex justify-between text-slate-600">
                  <span>Quantity</span>
                  <span>× {quantity}</span>
                </div>

                {pricing.expressFee > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Express Priority Print</span>
                    <span>+{formatMoney(pricing.expressFee)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xl font-black text-slate-900">
                  <span>Total Due at Counter</span>
                  <span>{formatMoney(pricing.estimatedTotal)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting || checkingStock || stockUnavailable}
                onClick={handleSubmitOrder}
                className="touch-card mt-2 flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 text-lg font-extrabold text-white shadow-lg hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Send className="h-6 w-6" />
                )}
                <span>
                  {submitting
                    ? 'Sending to Print Counter...'
                    : 'Send Order to Counter'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <PriceSummaryBar
        onBack={() => navigate('/designs')}
        backLabel="Change Design"
        title="Ready to print?"
        subtitle="Pay at the counter after confirming"
        price={pricing.estimatedTotal}
      />
    </div>
  );
}
