import { z } from 'zod'

export const CategoryEnum = z.enum([
  'Electronics',
  'Home & Living',
  'Fashion',
  'Vehicles',
  'Services',
])

export type Category = z.infer<typeof CategoryEnum>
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
  description: z.string().trim().max(500).optional(),
})

export type CreateRequestInput = z.infer<typeof CreateRequestInputSchema>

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
