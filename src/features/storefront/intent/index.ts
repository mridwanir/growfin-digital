import { StorefrontIntentActionTrigger } from './action-trigger'
import { useStorefrontIntent } from './context'
import { StorefrontIntentCustomizationModal } from './customization-modal'
import { StorefrontIntentFloatingSafetyTrigger } from './floating-safety-trigger'
import { StorefrontIntentRoot } from './root'
import { StorefrontIntentSheet } from './sheet'
import { StorefrontIntentTrayTrigger } from './tray-trigger'

export const StorefrontIntent = {
  ActionTrigger: StorefrontIntentActionTrigger,
  CustomizationModal: StorefrontIntentCustomizationModal,
  FloatingSafetyTrigger: StorefrontIntentFloatingSafetyTrigger,
  Root: StorefrontIntentRoot,
  Sheet: StorefrontIntentSheet,
  TrayTrigger: StorefrontIntentTrayTrigger,
  useIntent: useStorefrontIntent,
}

export {
  StorefrontIntentActionTrigger,
  type StorefrontIntentActionTriggerProps,
} from './action-trigger'
export {
  getTransactionIntentAdapter,
  type TransactionIntentAdapter,
  type TransactionIntentAnalyticsMetadata,
  type TransactionIntentSubmitFailure,
  type TransactionIntentSubmitPayload,
  type TransactionIntentSubmitResult,
  type TransactionIntentSubmitSuccess,
} from './adapter'
export {
  type StorefrontIntentContextValue,
  type StorefrontIntentTenant,
  useOptionalStorefrontIntent,
  useStorefrontIntent,
} from './context'
export {
  StorefrontIntentCustomizationModal,
  type StorefrontIntentCustomizationModalProps,
} from './customization-modal'
export {
  StorefrontIntentFloatingSafetyTrigger,
  type StorefrontIntentFloatingSafetyTriggerProps,
} from './floating-safety-trigger'
export { StorefrontIntentRoot, type StorefrontIntentRootProps } from './root'
export {
  StorefrontIntentSheet,
  type StorefrontIntentSheetProps,
  type StorefrontIntentSheetTenant,
} from './sheet'
export { StorefrontIntentTrayTrigger, type StorefrontIntentTrayTriggerProps } from './tray-trigger'
