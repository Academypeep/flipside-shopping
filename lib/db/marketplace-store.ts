import type {
  Category,
  ConversationMessage,
  CreateConversationMessageInput,
  CreateOfferInput,
  CreateRequestInput,
  IntentType,
  MarketRequest,
  Offer,
  RequestStatus,
} from './types'
import { parseBudgetAmount } from './types'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/database.types'

type RequestRow = Database['public']['Tables']['requests']['Row']
type OfferRow = Database['public']['Tables']['offers']['Row']
type ConversationRow = Database['public']['Tables']['conversations']['Row']
type MessageRow = Database['public']['Tables']['messages']['Row']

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
    intentType: row.intent_type,
    initialOfferAmount: Number(row.initial_offer_amount),
    hasTradeSweetener: row.has_trade_sweetener,
    ...(row.trade_sweetener_desc ? { tradeSweetenerDesc: row.trade_sweetener_desc } : {}),
    deadlineAt: row.deadline_at,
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

function toConversationMessage(row: MessageRow): ConversationMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    body: row.body,
    messageType: row.message_type,
    metadata: row.metadata,
    createdAt: row.created_at,
  }
}

class MarketplaceStore {
  async list(options?: {
    category?: Category
    intentType?: IntentType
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
    if (options?.intentType) {
      request = request.eq('intent_type', options.intentType)
    }

    const query = options?.query?.trim().replace(/[%_\\]/g, '\\$&')
    if (query) {
      request = request.ilike('title', `%${query}%`)
    }

    const { data, error, count } = await request.range(offset, offset + limit - 1)
    if (error) throw error
    const rows = data ?? []
    let offerCounts = new Map<string, number>()
    if (rows.length > 0) {
      const { data: counts, error: countError } = await supabase.rpc('get_request_offer_counts', {
        request_ids: rows.map((row) => row.id),
      })
      if (countError) throw countError
      offerCounts = new Map((counts ?? []).map((entry) => [entry.request_id, Number(entry.offer_count)]))
    }

    return {
      items: rows.map((row) => ({ ...toMarketRequest(row), offerCount: offerCounts.get(row.id) ?? 0 })),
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
    const initialOfferAmount = parseBudgetAmount(input.initialOffer ?? input.budget)
    if (initialOfferAmount === null) {
      throw new Error('Enter a valid KES starting offer.')
    }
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
        intent_type: input.intentType,
        initial_offer_amount: initialOfferAmount,
        has_trade_sweetener: Boolean(input.tradeSweetenerDesc),
        trade_sweetener_desc: input.tradeSweetenerDesc || null,
        deadline_at: input.deadlineAt ?? null,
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

  async getRequestOwnerId(requestId: string): Promise<string | null> {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase
      .from('requests')
      .select('owner_id')
      .eq('id', requestId)
      .maybeSingle()
    if (error) throw error
    return data?.owner_id ?? null
  }

  async addOffer(requestId: string, input: CreateOfferInput, sellerId: string): Promise<Offer> {
    const supabase = await createSupabaseServerClient()
    const { data: request, error: requestError } = await supabase
      .from('requests')
      .select('owner_id,budget_amount,status')
      .eq('id', requestId)
      .maybeSingle()
    if (requestError) throw requestError
    if (!request) throw new Error('REQUEST_NOT_FOUND')
    if (request.status !== 'open') throw new Error('REQUEST_NOT_OPEN')
    if (request.owner_id === sellerId) throw new Error('CANNOT_OFFER_OWN_REQUEST')
    if (input.amount > Number(request.budget_amount)) throw new Error('OFFER_OVER_CEILING')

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

  async openConversation(offerId: string, userId: string): Promise<ConversationRow> {
    const supabase = await createSupabaseServerClient()
    const { data: offer, error: offerError } = await supabase
      .from('offers')
      .select('*')
      .eq('id', offerId)
      .maybeSingle()
    if (offerError) throw offerError
    if (!offer) throw new Error('OFFER_NOT_FOUND')

    const { data: request, error: requestError } = await supabase
      .from('requests')
      .select('owner_id')
      .eq('id', offer.request_id)
      .maybeSingle()
    if (requestError) throw requestError
    if (!request) throw new Error('REQUEST_NOT_FOUND')
    if (request.owner_id !== userId && offer.seller_id !== userId) {
      throw new Error('NOT_CONVERSATION_PARTICIPANT')
    }

    const { data: existing, error: existingError } = await supabase
      .from('conversations')
      .select('*')
      .eq('offer_id', offerId)
      .maybeSingle()
    if (existingError) throw existingError
    if (existing) return existing

    const { data: created, error: createError } = await supabase
      .from('conversations')
      .insert({
        request_id: offer.request_id,
        offer_id: offer.id,
        requester_id: request.owner_id,
        seller_id: offer.seller_id,
      })
      .select('*')
      .single()
    if (!createError) return created
    if (createError.code !== '23505') throw createError

    const { data: raced, error: racedError } = await supabase
      .from('conversations')
      .select('*')
      .eq('offer_id', offerId)
      .maybeSingle()
    if (racedError) throw racedError
    if (!raced) throw createError
    return raced
  }

  async listConversationMessages(conversationId: string): Promise<ConversationMessage[]> {
    const supabase = await createSupabaseServerClient()
    const { data: conversation, error: conversationError } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .maybeSingle()
    if (conversationError) throw conversationError
    if (!conversation) throw new Error('CONVERSATION_NOT_FOUND')

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(100)
    if (error) throw error
    return (data ?? []).map(toConversationMessage)
  }

  async addConversationMessage(
    conversationId: string,
    input: CreateConversationMessageInput,
    senderId: string,
  ): Promise<ConversationMessage> {
    const supabase = await createSupabaseServerClient()
    const { data: conversation, error: conversationError } = await supabase
      .from('conversations')
      .select('id,request_id')
      .eq('id', conversationId)
      .maybeSingle()
    if (conversationError) throw conversationError
    if (!conversation) throw new Error('CONVERSATION_NOT_FOUND')

    if (input.messageType === 'counter_offer') {
      const { data: request, error: requestError } = await supabase
        .from('requests')
        .select('budget_amount,currency')
        .eq('id', conversation.request_id)
        .maybeSingle()
      if (requestError) throw requestError
      if (!request) throw new Error('REQUEST_NOT_FOUND')
      if (Number(input.metadata.amount) > Number(request.budget_amount)) {
        throw new Error('COUNTER_OFFER_OVER_CEILING')
      }
      if (input.metadata.currency && input.metadata.currency !== request.currency) {
        throw new Error('COUNTER_OFFER_CURRENCY_MISMATCH')
      }
    }

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        body: input.body,
        message_type: input.messageType,
        metadata: input.metadata,
      })
      .select('*')
      .single()
    if (error) throw error
    return toConversationMessage(data)
  }

  async acceptOffer(requestId: string, offerId: string): Promise<void> {
    const supabase = await createSupabaseServerClient()
    const { error } = await supabase.rpc('accept_marketplace_offer', {
      target_request_id: requestId,
      target_offer_id: offerId,
    })
    if (error) throw error
  }
}

export const marketplaceStore = new MarketplaceStore()
