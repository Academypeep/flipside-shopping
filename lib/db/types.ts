import { z } from 'zod'

export const CategoryEnum = z.enum([
  'Electronics',
  'Home & Living',
  'Fashion',
  'Vehicles',
  'Services',
])

export type Category = z.infer<typeof CategoryEnum>
export const IntentTypeEnum = z.enum([
  'GOODS_SOURCING',
  'ERRAND_DELIVERY',
  'SERVICE_TASK',
  'CASH_PLUS_TRADE',
])
export type IntentType = z.infer<typeof IntentTypeEnum>
export const RequestStatusEnum = z.enum(['open', 'matched', 'completed', 'cancelled'])
export type RequestStatus = z.infer<typeof RequestStatusEnum>

export const MarketRequestSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(3).max(120),
  category: CategoryEnum,
  location: z.string().min(2).max(100),
  budget: z.string().min(1).max(50),
  budgetAmount: z.number().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  status: RequestStatusEnum,
  time: z.string(),
  initials: z.string().min(1).max(3),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  createdAt: z.string().datetime(),
  description: z.string().max(500).optional(),
  intentType: IntentTypeEnum.optional(),
  initialOfferAmount: z.number().nonnegative().optional(),
  hasTradeSweetener: z.boolean().optional(),
  tradeSweetenerDesc: z.string().max(250).optional(),
  deadlineAt: z.string().datetime().nullable().optional(),
  offerCount: z.number().int().nonnegative().optional(),
})

export type MarketRequest = z.infer<typeof MarketRequestSchema>

export const CreateRequestInputSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120, 'Title too long'),
  category: CategoryEnum.default('Electronics'),
  location: z.string().trim().min(2, 'Location is required').max(100).default('Nairobi, KE'),
  budget: z.string()
    .trim()
    .min(1, 'Budget is required')
    .max(50)
    .refine((value) => parseBudgetAmount(value) !== null, 'Enter a valid KES amount'),
  intentType: IntentTypeEnum.default('GOODS_SOURCING'),
  initialOffer: z.string().trim().max(50).optional(),
  tradeSweetenerDesc: z.string().trim().max(250).optional(),
  deadlineAt: z.string().datetime({ offset: true }).optional(),
  description: z.string().trim().max(500).optional(),
}).superRefine((value, context) => {
  const ceiling = parseBudgetAmount(value.budget)
  if (value.initialOffer) {
    const offer = parseBudgetAmount(value.initialOffer)
    if (offer === null) {
      context.addIssue({
        code: 'custom',
        path: ['initialOffer'],
        message: 'Enter a valid KES starting offer',
      })
    } else if (ceiling !== null && offer > ceiling) {
      context.addIssue({
        code: 'custom',
        path: ['initialOffer'],
        message: 'Starting offer cannot exceed the hard budget ceiling',
      })
    }
  }
  if (value.deadlineAt && Date.parse(value.deadlineAt) <= Date.now()) {
    context.addIssue({
      code: 'custom',
      path: ['deadlineAt'],
      message: 'Choose a deadline in the future',
    })
  }
})

export type CreateRequestInput = z.infer<typeof CreateRequestInputSchema>
export type ConversationMessageType = 'text' | 'counter_offer' | 'proof_photo'

export interface ConversationMessage {
  id: string
  conversationId: string
  senderId: string
  body: string
  messageType: ConversationMessageType
  metadata: Record<string, unknown>
  createdAt: string
}

export const CreateConversationMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  messageType: z.enum(['text', 'counter_offer']).default('text'),
  metadata: z.record(z.string(), z.unknown()).default({}),
}).superRefine((value, context) => {
  const metadataEntries = Object.entries(value.metadata)
  if (metadataEntries.length > 5) {
    context.addIssue({
      code: 'custom',
      path: ['metadata'],
      message: 'Too many structured offer details',
    })
    return
  }
  const allowedKeys = new Set([
    'amount',
    'currency',
    'acceptsTrade',
    'tradeTerms',
    'estimatedDeliveryAt',
  ])
  for (const [key, item] of metadataEntries) {
    if (!allowedKeys.has(key)) {
      context.addIssue({
        code: 'custom',
        path: ['metadata', key],
        message: 'Unsupported offer detail',
      })
      continue
    }
    if (key === 'amount' && (
      typeof item !== 'number'
      || !Number.isFinite(item)
      || item <= 0
      || item > 9_999_999_999.99
    )) {
      context.addIssue({
        code: 'custom',
        path: ['metadata', key],
        message: 'Counter-offer amount must be a positive, supported amount',
      })
    }
    if (key === 'currency' && (typeof item !== 'string' || !/^[A-Z]{3}$/.test(item))) {
      context.addIssue({
        code: 'custom',
        path: ['metadata', key],
        message: 'Currency must be a three-letter code',
      })
    }
    if (key === 'acceptsTrade' && typeof item !== 'boolean') {
      context.addIssue({
        code: 'custom',
        path: ['metadata', key],
        message: 'Trade acceptance must be true or false',
      })
    }
    if (key === 'tradeTerms' && (typeof item !== 'string' || item.length > 250)) {
      context.addIssue({
        code: 'custom',
        path: ['metadata', key],
        message: 'Trade terms must be 250 characters or fewer',
      })
    }
    if (key === 'estimatedDeliveryAt' && item !== null && (
      typeof item !== 'string'
      || !z.string().datetime({ offset: true }).safeParse(item).success
    )) {
      context.addIssue({
        code: 'custom',
        path: ['metadata', key],
        message: 'Delivery estimate must be a valid timestamp',
      })
    }
  }
  if (value.messageType === 'text' && Object.keys(value.metadata).length > 0) {
    context.addIssue({
      code: 'custom',
      path: ['metadata'],
      message: 'Text messages cannot include structured offer details',
    })
  }
  if (value.messageType === 'counter_offer') {
    const amount = value.metadata.amount
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      context.addIssue({
        code: 'custom',
        path: ['metadata', 'amount'],
        message: 'Counter-offer amount must be a positive number',
      })
    }
  }
})

export type CreateConversationMessageInput = z.infer<typeof CreateConversationMessageSchema>

export const OfferSchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().uuid(),
  amount: z.number().positive(),
  sellerId: z.string().uuid(),
  notes: z.string().max(500).optional(),
  status: z.enum(['pending', 'accepted', 'declined', 'withdrawn']),
  createdAt: z.string().datetime(),
})

export type Offer = z.infer<typeof OfferSchema>

export const CreateOfferInputSchema = z.object({
  amount: z.number().positive('Offer amount must be greater than zero'),
  notes: z.string().trim().max(500).optional(),
})

export type CreateOfferInput = z.infer<typeof CreateOfferInputSchema>

export const AuthCredentialsSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
})

export const SignUpSchema = AuthCredentialsSchema.extend({
  displayName: z.string().trim().min(1).max(80),
})

export type AuthUser = {
  id: string
  email: string
  name: string
}

export function parseBudgetAmount(value: string): number | null {
  const amountText = value.trim().replace(/^KES\s*/i, '').replace(/,/g, '')
  if (!/^\d+(?:\.\d{1,2})?$/.test(amountText)) return null

  const amount = Number(amountText)
  return Number.isFinite(amount) && amount > 0 && amount <= 9_999_999_999.99 ? amount : null
}
