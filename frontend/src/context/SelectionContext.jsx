import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { customerApi } from '../api/customerApi.js';
import { useSocketStore } from '../store/useSocketStore.js';

const STORAGE_KEY = 'case_studio_kiosk_selection_v1';

export const DEFAULT_CUSTOMIZATION = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  backgroundColor: '#0f172a',
  textColor: '#ffffff',
  fontFamily: 'sans',
  filter: 'none',
};

const INITIAL_STATE = {
  brand: null,
  phoneModel: null,
  caseType: null,
  blankColor: 'Black',
  effectiveBlankPrice: 0,
  designSource: 'CATALOG',
  designTemplate: null,
  uploadedAsset: null,
  customText: '',
  customization: { ...DEFAULT_CUSTOMIZATION },
  quantity: 1,
  priority: 'NORMAL',
  customerName: '',
  customerPhone: '',
  notes: '',
  submittedOrder: null,
};

function readInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw);
    return {
      ...INITIAL_STATE,
      ...parsed,
      customization: {
        ...DEFAULT_CUSTOMIZATION,
        ...(parsed.customization || {}),
      },
    };
  } catch {
    return INITIAL_STATE;
  }
}

function isLocalHostOrLan() {
  try {
    const host = window.location.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      host.endsWith('.local')
    );
  } catch {
    return true;
  }
}

function resolveStationCode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('station');
    if (fromQuery && fromQuery.trim()) {
      const code = fromQuery.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
      if (code) {
        localStorage.setItem('case_studio_station_code', code);
        return code;
      }
    }
    const stored = localStorage.getItem('case_studio_station_code');
    if (stored) return stored;

    if (isLocalHostOrLan()) {
      return 'TAB-KIOSK-01';
    }

    const generated = `WEB-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    localStorage.setItem('case_studio_station_code', generated);
    return generated;
  } catch {
    return 'TAB-KIOSK-01';
  }
}

const SelectionContext = createContext(null);

export function SelectionProvider({ children }) {
  const [stationCode] = useState(() => resolveStationCode());
  const [state, setState] = useState(() => readInitialState());
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [isSynced, setIsSynced] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  const bumpCatalogVersion = useCallback(() => {
    setCatalogVersion((v) => v + 1);
  }, []);

  const syncDraftToCounter = useCallback(
    (step, draftState) => {
      const socketState = useSocketStore.getState();

      if (!draftState) {
        const sentOverSocket = socketState.emitCartClear(stationCode);
        if (!sentOverSocket) {
          customerApi.syncDraft({ step, draft: null }, stationCode).catch(() => {});
        }
        return;
      }

      const payload = {
        stationId: stationCode,
        step,
        draft: {
          brandName: draftState.brand?.name || null,
          modelName: draftState.phoneModel?.name || null,
          caseTypeName: draftState.caseType?.name || null,
          blankColor: draftState.blankColor || null,
          designTitle:
            draftState.designTemplate?.title ||
            draftState.uploadedAsset?.originalName ||
            (draftState.customText ? 'Custom Text' : null),
        },
      };

      const sentOverSocket = socketState.emitCartSync(payload);
      if (!sentOverSocket) {
        customerApi.syncDraft(payload, stationCode).catch(() => {});
      }
    },
    [stationCode]
  );

  const selectBrand = useCallback(
    (brand) => {
      setState((prev) => {
        const brandChanged = prev.brand?.id !== brand?.id;
        const next = {
          ...prev,
          brand,
          phoneModel: brandChanged ? null : prev.phoneModel,
          caseType: brandChanged ? null : prev.caseType,
          blankColor: brandChanged ? 'Black' : prev.blankColor,
          effectiveBlankPrice: brandChanged ? 0 : prev.effectiveBlankPrice,
          submittedOrder: null,
        };
        syncDraftToCounter('brand', next);
        return next;
      });
    },
    [syncDraftToCounter]
  );

  const selectPhoneModel = useCallback(
    (phoneModel) => {
      setState((prev) => {
        const modelChanged = prev.phoneModel?.id !== phoneModel?.id;
        const nextBrand = phoneModel?.brand || prev.brand;
        const next = {
          ...prev,
          brand: nextBrand,
          phoneModel,
          caseType: modelChanged ? null : prev.caseType,
          blankColor: modelChanged ? 'Black' : prev.blankColor,
          effectiveBlankPrice: modelChanged ? 0 : prev.effectiveBlankPrice,
          submittedOrder: null,
        };
        syncDraftToCounter('model', next);
        return next;
      });
    },
    [syncDraftToCounter]
  );

  const selectCaseType = useCallback(
    (caseType, blankColor = 'Black', effectiveBlankPrice = null) => {
      setState((prev) => {
        const resolvedPrice =
          effectiveBlankPrice !== null && effectiveBlankPrice !== undefined
            ? Number(effectiveBlankPrice)
            : Number(caseType?.basePrice ?? 0);

        const next = {
          ...prev,
          caseType,
          blankColor,
          effectiveBlankPrice: resolvedPrice,
          submittedOrder: null,
        };
        syncDraftToCounter('caseType', next);
        return next;
      });
    },
    [syncDraftToCounter]
  );

  const selectCatalogDesign = useCallback(
    (designTemplate) => {
      setState((prev) => {
        const next = {
          ...prev,
          designSource: 'CATALOG',
          designTemplate,
          uploadedAsset: null,
          customization: { ...DEFAULT_CUSTOMIZATION },
          submittedOrder: null,
        };
        syncDraftToCounter('design', next);
        return next;
      });
    },
    [syncDraftToCounter]
  );

  const selectUploadedAsset = useCallback(
    (uploadedAsset) => {
      setState((prev) => {
        const next = {
          ...prev,
          designSource: 'CUSTOMER_UPLOAD',
          uploadedAsset,
          designTemplate: null,
          customization: { ...DEFAULT_CUSTOMIZATION },
          submittedOrder: null,
        };
        syncDraftToCounter('upload', next);
        return next;
      });
    },
    [syncDraftToCounter]
  );

  const selectCustomTextMode = useCallback(() => {
    setState((prev) => {
      const next = {
        ...prev,
        designSource: 'CUSTOM_TEXT',
        designTemplate: null,
        uploadedAsset: null,
        customText: prev.customText || 'My Custom Case',
        customization: { ...DEFAULT_CUSTOMIZATION },
        submittedOrder: null,
      };
      syncDraftToCounter('custom_text', next);
      return next;
    });
  }, [syncDraftToCounter]);

  const setCustomText = useCallback((customText) => {
    setState((prev) => ({ ...prev, customText }));
  }, []);

  const updateCustomization = useCallback((patch) => {
    setState((prev) => ({
      ...prev,
      customization: {
        ...prev.customization,
        ...patch,
      },
    }));
  }, []);

  const resetCustomization = useCallback(() => {
    setState((prev) => ({
      ...prev,
      customization: { ...DEFAULT_CUSTOMIZATION },
    }));
  }, []);

  const setQuantity = useCallback((quantity) => {
    const safeQty = Math.max(1, Math.min(20, Number.parseInt(quantity, 10) || 1));
    setState((prev) => ({ ...prev, quantity: safeQty }));
  }, []);

  const setPriority = useCallback((priority) => {
    setState((prev) => ({ ...prev, priority }));
  }, []);

  const setCustomerInfo = useCallback((patch) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setSubmittedOrder = useCallback(
    (submittedOrder) => {
      setState((prev) => ({
        ...prev,
        submittedOrder: submittedOrder
          ? {
              ...submittedOrder,
              customerName:
                submittedOrder.customerName ?? prev.submittedOrder?.customerName ?? null,
            }
          : null,
      }));
      if (submittedOrder) {
        useSocketStore.getState().emitCartClear(stationCode);
      }
    },
    [stationCode]
  );

  const resetSelection = useCallback(() => {
    setState(INITIAL_STATE);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    syncDraftToCounter('reset', null);
  }, [syncDraftToCounter]);

  const pricing = useMemo(() => {
    const blankPrice = Number(state.effectiveBlankPrice ?? state.caseType?.basePrice ?? 0);
    const setupFee = Number(state.caseType?.printSetupFee ?? 0);
    const designExtra =
      state.designSource === 'CATALOG'
        ? Number(state.designTemplate?.extraPrice ?? 0)
        : 0;
    const unitPrice = Number((blankPrice + setupFee + designExtra).toFixed(2));
    const expressFee = state.priority === 'EXPRESS' ? 5 : 0;
    const itemsTotal = Number((unitPrice * state.quantity).toFixed(2));
    const estimatedTotal = Number((itemsTotal + expressFee).toFixed(2));

    return {
      blankPrice,
      setupFee,
      designExtra,
      unitPrice,
      expressFee,
      itemsTotal,
      estimatedTotal,
    };
  }, [
    state.effectiveBlankPrice,
    state.caseType,
    state.designSource,
    state.designTemplate,
    state.quantity,
    state.priority,
  ]);

  const hasDesignSelected = Boolean(
    (state.designSource === 'CATALOG' && state.designTemplate) ||
      (state.designSource === 'CUSTOMER_UPLOAD' && state.uploadedAsset) ||
      (state.designSource === 'CUSTOM_TEXT' && state.customText.trim())
  );

  const hasStartedSelection = Boolean(
    state.brand || state.phoneModel || state.caseType || hasDesignSelected
  );

  // Shared tablet kiosk privacy reset: wipe customer PII & uploads after idle timeout
  useEffect(() => {
    if (!hasStartedSelection && !state.submittedOrder) return undefined;

    const timeoutMs = state.submittedOrder ? 60 * 1000 : 180 * 1000;
    let timerId = null;

    const scheduleReset = () => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(() => {
        resetSelection();
      }, timeoutMs);
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, scheduleReset, { passive: true }));
    scheduleReset();

    return () => {
      if (timerId) clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, scheduleReset));
    };
  }, [hasStartedSelection, state.submittedOrder, resetSelection]);

  const value = useMemo(
    () => ({
      ...state,
      stationCode,
      catalogVersion,
      isSynced,
      setIsSynced,
      bumpCatalogVersion,
      pricing,
      hasDesignSelected,
      hasStartedSelection,
      selectBrand,
      selectPhoneModel,
      selectCaseType,
      selectCatalogDesign,
      selectUploadedAsset,
      selectCustomTextMode,
      setCustomText,
      updateCustomization,
      resetCustomization,
      setQuantity,
      setPriority,
      setCustomerInfo,
      setSubmittedOrder,
      resetSelection,
    }),
    [
      state,
      stationCode,
      catalogVersion,
      isSynced,
      bumpCatalogVersion,
      pricing,
      hasDesignSelected,
      hasStartedSelection,
      selectBrand,
      selectPhoneModel,
      selectCaseType,
      selectCatalogDesign,
      selectUploadedAsset,
      selectCustomTextMode,
      setCustomText,
      updateCustomization,
      resetCustomization,
      setQuantity,
      setPriority,
      setCustomerInfo,
      setSubmittedOrder,
      resetSelection,
    ]
  );

  return (
    <SelectionContext.Provider value={value}>
      {children}
    </SelectionContext.Provider>
  );
}

export function useSelection() {
  const ctx = useContext(SelectionContext);
  if (!ctx) {
    throw new Error('useSelection must be used inside SelectionProvider');
  }
  return ctx;
}
