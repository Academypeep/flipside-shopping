import type { Category, CreateOfferInput, CreateRequestInput, MarketRequest, Offer, RequestStatus } from './types'
import { parseBudgetAmount } from './types'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/database.types'

type RequestRow = Database['public']['Tables']['requests']['Row']
type OfferRow = Database['public']['Tables']['offers']['Row']

const categoryColors: Record<Category, string> = {
  Electronics: '#dce6f0',
  'Home & Living': '#e8dfd2',
  Fashion: '#ead8d3',
  Vehicles: '#d8e0e8',
  Services: '#d9e4e1',
}

function elapsedTime(createdAt: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 60_000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function initialsFor(title: string): string {
  const words = title.trim().split(/\s+/)
  return `${words[0]?.[0] ?? 'R'}${words[1]?.[0] ?? words[0]?.[1] ?? ''}`.toUpperCase()
}

function toMarketRequest(row: RequestRow): MarketRequest {
  const budgetAmount = Number(row.budget_amount)
  const budget = new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: row.currency,
    maximumFractionDigits: 2,
  }).format(budgetAmount)

  return {
    id: row.id,
    title: row.title,
    category: row.category,
    location: row.location,
    budget,
    budgetAmount,
    currency: row.currency,
    status: row.status,
    time: elapsedTime(row.created_at),
    initials: initialsFor(row.title),
    color: categoryColors[row.category],
    createdAt: row.created_at,
    ...(row.description ? { description: row.description } : {}),
  }
}

function toOffer(row: OfferRow): Offer {
  return {
    id: row.id,
    requestId: row.request_id,
    amount: Number(row.amount),
    sellerId: row.seller_id,
    ...(row.notes ? { notes: row.notes } : {}),
    status: row.status,
    createdAt: row.created_at,
  }
}

class MarketplaceStore {
  async list(options?: {
    category?: Category
    query?: string
    status?: RequestStatus | 'all'
    page?: number
    limit?: number
  }): Promise<{ items: MarketRequest[]; total: number; page: number; limit: number }> {
    const page = Math.max(1, options?.page ?? 1)
    const limit = Math.max(1, Math.min(50, options?.limit ?? 12))
    const offset = (page - 1) * limit
    const supabase = await createSupabaseServerClient()

    let request = supabase
      .from('requests')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })

    if (options?.status === 'all') {
      request = request.in('status', ['open', 'completed'])
    } else {
      request = request.eq('status', options?.status ?? 'open')
    }

    if (options?.category) {
      request = request.eq('category', options.category)
    }

    const query = options?.query?.trim().replace(/[%_\\]/g, '\\$&')
    if (query) {
      request = request.ilike('title', `%${query}%`)
    }

    const { data, error, count } = await request.range(offset, offset + limit - 1)
    if (error) throw error

    return {
      items: (data ?? []).map(toMarketRequest),
      total: count ?? 0,
      page,
      limit,
    }
  }

  async findById(id: string): Promise<MarketRequest | null> {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.from('requests').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    return data ? toMarketRequest(data) : null
  }

  async create(input: CreateRequestInput, ownerId: string): Promise<MarketRequest> {
    const budgetAmount = parseBudgetAmount(input.budget)
    if (budgetAmount === null) {
      throw new Error('Enter a valid KES budget, for example 45000 or KES 45,000.')
    }

    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('requests')
      .insert({
        owner_id: ownerId,
        title: input.title,
        category: input.category,
        location: input.location,
        budget_amount: budgetAmount,
        currency: 'KES',
        description: input.description ?? null,
      })
      .select('*')
      .single()

    if (error) throw error
    return toMarketRequest(data)
  }

  async getOffers(requestId: string): Promise<Offer[]> {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('offers')
      .select('*')
      .eq('request_id', requestId)
      .order('created_at', { ascending: false })

    if (error) throw error
    return (data ?? []).map(toOffer)
  }

  async addOffer(requestId: string, input: CreateOfferInput, sellerId: string): Promise<Offer> {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('offers')
      .insert({
        request_id: requestId,
        seller_id: sellerId,
        amount: input.amount,
        notes: input.notes ?? null,
      })
      .select('*')
      .single()

    if (error) throw error
    return toOffer(data)
  }
}

export const marketplaceStore = new MarketplaceStore()
